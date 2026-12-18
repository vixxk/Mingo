import { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useFocusEffect } from 'expo-router';
import { hp, wp, ms } from '../../utils/responsive';
import { payoutAPI } from '../../utils/api';
import {
  PAYOUT_STATUS_CONFIG,
  formatINR,
  maskAccountNumber,
  formatCreditTimeline,
  formatPayoutDate,
} from '../../utils/payoutHelpers';
import StatusPopup from '../../components/shared/StatusPopup';

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const FormField = ({
  icon,
  label,
  value,
  onChange,
  placeholder,
  keyboardType = 'default',
  maxLength,
  uppercase = false,
  required = true,
}) => (
  <View style={styles.fieldGroup}>
    <View style={styles.fieldIconWrap}>
      <Ionicons name={icon} size={ms(16.5)} color="#A78BFA" />
    </View>
    <View style={styles.fieldBody}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={{ color: '#F87171' }}> *</Text> : null}
      </Text>
      <TextInput
        style={styles.fieldInput}
        placeholder={placeholder}
        placeholderTextColor="#4B5563"
        value={value}
        onChangeText={(t) => onChange(uppercase ? t.toUpperCase() : t)}
        keyboardType={keyboardType}
        maxLength={maxLength}
        autoCapitalize={uppercase ? 'characters' : 'words'}
      />
    </View>
  </View>
);

export default function PayoutScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dashboard metrics
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [availableForPayout, setAvailableForPayout] = useState(0);
  const [totalPaidAmount, setTotalPaidAmount] = useState(0);
  const [minPayoutAmount, setMinPayoutAmount] = useState(3000);
  const [tdsRate, setTdsRate] = useState(10);
  const [creditMin, setCreditMin] = useState(1);
  const [creditMax, setCreditMax] = useState(7);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [inFlightAmount, setInFlightAmount] = useState(0);
  const [recentRequests, setRecentRequests] = useState([]);
  const [unreadUpdates, setUnreadUpdates] = useState(0);

  // Whiteboard payout details form
  const [form, setForm] = useState({
    customerName: '',
    accountNumber: '',
    ifscCode: '',
    mobileNumber: '',
    bankName: '',
    panNumber: '',
  });
  const [saveBankAccount, setSaveBankAccount] = useState(true);
  const [showOptionalTax, setShowOptionalTax] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState('');

  const [popup, setPopup] = useState({
    visible: false,
    type: 'success',
    title: '',
    message: '',
    onConfirm: null,
    confirmText: 'Continue',
  });

  const showPopup = (type, title, message, onConfirm = null, confirmText = 'Continue', messageAlign = 'center') => {
    setPopup({ visible: true, type, title, message, onConfirm, confirmText, messageAlign });
  };

  const closePopup = () => {
    setPopup((prev) => ({ ...prev, visible: false, onConfirm: null }));
  };

  const applyDashboard = (data) => {
    setTotalEarnings(data.totalEarnings || 0);
    setAvailableForPayout(data.availableForPayout ?? 0);
    setTotalPaidAmount(data.totalPaidAmount || 0);
    setMinPayoutAmount(Math.max(3000, Number(data.minPayoutAmount) || 3000));
    setTdsRate(data.tdsRate ?? 10);
    if (data.creditTimeline) {
      setCreditMin(Math.max(1, data.creditTimeline.min ?? 1));
      setCreditMax(Math.max(1, data.creditTimeline.max ?? 7));
    }
    setHasPendingRequest(!!data.hasPendingRequest);
    setInFlightAmount(data.inFlightAmount || 0);
    setRecentRequests(data.recentRequests || []);

    if (data.bankDetails) {
      setForm({
        customerName: data.bankDetails.customerName || '',
        accountNumber: data.bankDetails.accountNumber || '',
        ifscCode: data.bankDetails.ifscCode || '',
        mobileNumber: data.bankDetails.mobileNumber || data.bankDetails.phone || '',
        bankName: data.bankDetails.bankName || '',
        panNumber: data.bankDetails.panNumber || '',
      });
    }

    const avail = data.availableForPayout ?? 0;
    if (avail > 0) {
      setWithdrawalAmount((prev) => (prev && Number(prev) > 0 ? prev : String(Math.floor(avail))));
    }
  };

  const loadData = useCallback(async () => {
    try {
      const [dashRes, notifRes] = await Promise.all([
        payoutAPI.getDashboard(),
        payoutAPI.getNotifications(10).catch(() => null),
      ]);
      if (dashRes?.data) applyDashboard(dashRes.data);
      const list = notifRes?.data?.notifications || [];
      setUnreadUpdates(list.filter((n) => !n.isRead).length);
    } catch (err) {
      console.log('Payout dashboard load error:', err);
      showPopup('error', 'Load Failed', err.message || 'Failed to load payout details. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const spinAnim = useRef(new Animated.Value(0)).current;
  const handleRefresh = async () => {
    setRefreshing(true);
    spinAnim.setValue(0);
    Animated.timing(spinAnim, { toValue: 1, duration: 700, useNativeDriver: true }).start();
    await loadData();
  };
  const spin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const timelineRange = formatCreditTimeline(creditMin, creditMax);

  const handleSubmitRequest = () => {
    const customerName = form.customerName.trim();
    const accountNumber = form.accountNumber.replace(/\s+/g, '');
    const ifscCode = form.ifscCode.trim().toUpperCase();
    const mobileNumber = form.mobileNumber.replace(/[^0-9]/g, '');
    const amount = Number(withdrawalAmount);

    if (!customerName || customerName.length < 2) {
      showPopup('info', 'Customer Name Required', 'Please enter the bank account holder / customer name.');
      return;
    }
    if (!accountNumber || accountNumber.length < 6 || !/^[0-9]+$/.test(accountNumber)) {
      showPopup('info', 'Invalid Account Number', 'Please enter a valid bank account number (6 to 30 digits).');
      return;
    }
    if (!ifscCode || !IFSC_REGEX.test(ifscCode)) {
      showPopup('info', 'Invalid IFSC Code', 'Please enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    if (!/^[0-9]{10}$/.test(mobileNumber)) {
      showPopup('info', 'Invalid Mobile Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!amount || isNaN(amount) || amount <= 0) {
      showPopup('info', 'Invalid Withdrawal Amount', 'Please enter a valid withdrawal amount.');
      return;
    }
    if (amount < minPayoutAmount) {
      showPopup('info', 'Below Minimum Threshold', `Minimum threshold amount is Rs ${minPayoutAmount}.`);
      return;
    }
    if (amount > availableForPayout) {
      showPopup('info', 'Insufficient Balance', `Available to withdraw is ${formatINR(availableForPayout, true)}.`);
      return;
    }

    const netAfterTds = Math.round(amount * (1 - tdsRate / 100) * 100) / 100;
    showPopup(
      'confirm',
      'Confirm Payout Request',
      `Submit withdrawal request of ${formatINR(amount)} to ${customerName} (${maskAccountNumber(accountNumber)})?\n\n• Net payable after ${tdsRate}% TDS: ${formatINR(netAfterTds)}\n• Payout timeline: 7-9 days\n• All payouts are processed after verifying the amount.`,
      async () => {
        closePopup();
        setSubmitting(true);
        try {
          const res = await payoutAPI.submitRequest({
            amount,
            customerName,
            accountNumber,
            ifscCode,
            mobileNumber,
            saveBankAccount,
            bankName: form.bankName.trim(),
            panNumber: form.panNumber.trim().toUpperCase(),
          });
          if (res?.data) {
            showPopup(
              'success',
              'Request Submitted',
              `Your payout request of ${formatINR(res.data.amount)} has been submitted. You will be notified once payment is completed.`
            );
            setWithdrawalAmount('');
            await loadData();
          }
        } catch (err) {
          showPopup('error', 'Submission Failed', err.message || 'Failed to submit payout request.');
        } finally {
          setSubmitting(false);
        }
      },
      'Yes, Submit',
      'left'
    );
  };

  const previewGross = Number(withdrawalAmount) || 0;
  const previewTds = Math.round(previewGross * (tdsRate / 100) * 100) / 100;
  const previewNet = Math.round((previewGross - previewTds) * 100) / 100;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={wp(6)} color="#fff" />
          <Text style={styles.headerTitle}>Payout / Withdrawal</Text>
        </TouchableOpacity>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => router.push('/payout-history')}
            activeOpacity={0.75}
            style={styles.historyHeaderBtn}
          >
            <Ionicons name="receipt-outline" size={ms(16)} color="#C084FC" />
            <Text style={styles.historyHeaderBtnText}>History</Text>
            {unreadUpdates > 0 && <View style={styles.unreadHeaderDot} />}
          </TouchableOpacity>
          <TouchableOpacity onPress={handleRefresh} activeOpacity={0.7} style={styles.refreshBtn}>
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Ionicons name="refresh" size={ms(19)} color="#9CA3AF" />
            </Animated.View>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#A78BFA" colors={['#A78BFA']} />
        }
      >
        {loading ? (
          <View style={{ paddingTop: hp(2) }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.skeletonCard, { opacity: 1 - i * 0.2 }]} />
            ))}
          </View>
        ) : (
          <>
            {/* ─── Earnings Overview Card (Total Earnings + Available to Withdraw) ─── */}
            <LinearGradient
              colors={['#2A1445', '#170B2B', '#0D0618']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.earningsCard}
            >
              <View style={styles.earningsHeaderRow}>
                <View style={styles.earningsLockBadge}>
                  <Ionicons name="shield-checkmark" size={ms(11)} color="#34D399" />
                  <Text style={styles.earningsLockText}>Ledger Verified</Text>
                </View>
                {(totalPaidAmount > 0 || inFlightAmount > 0) && (
                  <Text style={styles.settledText}>
                    Paid: {formatINR(totalPaidAmount)}
                    {inFlightAmount > 0 ? ` • Pending: ${formatINR(inFlightAmount)}` : ''}
                  </Text>
                )}
              </View>

              <View style={styles.metricsSplitRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Total Earnings</Text>
                  <Text style={styles.metricValue}>{formatINR(totalEarnings, true)}</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Available to Withdraw</Text>
                  <Text style={[styles.metricValue, { color: '#34D399' }]}>
                    {formatINR(availableForPayout, true)}
                  </Text>
                </View>
              </View>
            </LinearGradient>

            {/* ─── Payout / Withdrawal Details Card ─── */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <Ionicons name="card-outline" size={ms(16)} color="#A78BFA" />
              </View>
              <Text style={styles.sectionTitle}>Payout / Withdrawal Details</Text>
            </View>

            <View style={styles.card}>
              <FormField
                icon="person-outline"
                label="Customer Name"
                value={form.customerName}
                onChange={(v) => setForm((f) => ({ ...f, customerName: v }))}
                placeholder="Account holder full name"
                maxLength={100}
              />
              <FormField
                icon="card-outline"
                label="Bank Account No."
                value={form.accountNumber}
                onChange={(v) => setForm((f) => ({ ...f, accountNumber: v.replace(/[^0-9]/g, '') }))}
                placeholder="Enter bank account number"
                keyboardType="number-pad"
                maxLength={30}
              />
              <FormField
                icon="grid-outline"
                label="IFSC Code"
                value={form.ifscCode}
                onChange={(v) => setForm((f) => ({ ...f, ifscCode: v.replace(/\s+/g, '') }))}
                placeholder="e.g. HDFC0001234"
                uppercase
                maxLength={11}
              />
              <FormField
                icon="call-outline"
                label="Mobile Number"
                value={form.mobileNumber}
                onChange={(v) => setForm((f) => ({ ...f, mobileNumber: v.replace(/[^0-9]/g, '') }))}
                placeholder="10-digit mobile number"
                keyboardType="phone-pad"
                maxLength={10}
              />

              {/* Optional Bank Name / PAN toggle */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setShowOptionalTax((v) => !v)}
                style={styles.optionalToggleRow}
              >
                <Text style={styles.optionalToggleText}>
                  {showOptionalTax ? 'Hide optional bank / PAN details' : 'Add optional Bank Name or PAN (for TDS)'}
                </Text>
                <Ionicons name={showOptionalTax ? 'chevron-up' : 'chevron-down'} size={ms(15)} color="#9CA3AF" />
              </TouchableOpacity>

              {showOptionalTax && (
                <View style={{ marginTop: hp(0.6) }}>
                  <FormField
                    icon="business-outline"
                    label="Bank Name (Optional)"
                    value={form.bankName}
                    onChange={(v) => setForm((f) => ({ ...f, bankName: v }))}
                    placeholder="e.g. HDFC Bank"
                    maxLength={100}
                    required={false}
                  />
                  <FormField
                    icon="document-text-outline"
                    label="PAN Number (Optional)"
                    value={form.panNumber}
                    onChange={(v) => setForm((f) => ({ ...f, panNumber: v }))}
                    placeholder="e.g. ABCDE1234F"
                    uppercase
                    maxLength={10}
                    required={false}
                  />
                </View>
              )}

              {/* Save Bank Account Checkbox */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSaveBankAccount((prev) => !prev)}
                style={styles.checkboxRow}
              >
                <View style={[styles.checkboxBox, saveBankAccount && styles.checkboxBoxChecked]}>
                  {saveBankAccount && <Ionicons name="checkmark" size={ms(13)} color="#fff" />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkboxLabel}>Save Bank Account</Text>
                  <Text style={styles.checkboxSub}>Remember these details for your next withdrawal</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.rowDivider} />

              {/* Minimum Threshold Pill + Withdrawal Amount Input */}
              <View style={styles.thresholdBanner}>
                <Ionicons name="alert-circle-outline" size={ms(16)} color="#FCA5A5" />
                <Text style={styles.thresholdText}>Minimum threshold amount: Rs {minPayoutAmount}</Text>
              </View>

              <Text style={styles.amountFieldLabel}>Withdrawal Amount</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.amountPrefix}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  value={withdrawalAmount}
                  onChangeText={(t) => setWithdrawalAmount(t.replace(/[^0-9.]/g, ''))}
                  placeholder={`Min ${minPayoutAmount}`}
                  placeholderTextColor="#4B5563"
                  keyboardType="decimal-pad"
                />
              </View>

              {availableForPayout >= minPayoutAmount && (
                <View style={styles.quickChipsRow}>
                  <TouchableOpacity
                    style={styles.quickChip}
                    activeOpacity={0.7}
                    onPress={() => setWithdrawalAmount(String(minPayoutAmount))}
                  >
                    <Text style={styles.quickChipText}>Min ₹{minPayoutAmount}</Text>
                  </TouchableOpacity>
                  {availableForPayout / 2 >= minPayoutAmount && (
                    <TouchableOpacity
                      style={styles.quickChip}
                      activeOpacity={0.7}
                      onPress={() => setWithdrawalAmount(String(Math.floor(availableForPayout / 2)))}
                    >
                      <Text style={styles.quickChipText}>50%</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.quickChip, styles.quickChipMax]}
                    activeOpacity={0.7}
                    onPress={() => setWithdrawalAmount(String(Math.floor(availableForPayout)))}
                  >
                    <Text style={[styles.quickChipText, styles.quickChipTextMax]}>
                      Max ({formatINR(Math.floor(availableForPayout))})
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* TDS Preview */}
              {previewGross > 0 && (
                <View style={styles.tdsPreview}>
                  <View style={styles.tdsRow}>
                    <Text style={styles.tdsRowLabel}>Withdrawal Amount</Text>
                    <Text style={styles.tdsRowValue}>{formatINR(previewGross, true)}</Text>
                  </View>
                  <View style={styles.tdsRow}>
                    <Text style={styles.tdsRowLabel}>TDS Deduction ({tdsRate}%)</Text>
                    <Text style={[styles.tdsRowValue, { color: '#F87171' }]}>− {formatINR(previewTds, true)}</Text>
                  </View>
                  <View style={[styles.tdsRow, styles.tdsRowNet]}>
                    <Text style={styles.tdsRowNetLabel}>Net Payable to Bank</Text>
                    <Text style={styles.tdsRowNetValue}>{formatINR(previewNet, true)}</Text>
                  </View>
                </View>
              )}

              {hasPendingRequest ? (
                <View style={styles.pendingBanner}>
                  <Ionicons name="hourglass-outline" size={ms(16)} color="#F59E0B" />
                  <Text style={styles.pendingBannerText}>
                    You have a payout request ({formatINR(inFlightAmount)}) under verification. New requests can be placed once processed.
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.submitBtnWrap}
                  activeOpacity={0.85}
                  onPress={handleSubmitRequest}
                  disabled={submitting}
                >
                  <LinearGradient
                    colors={['#10B981', '#059669', '#047857']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.submitBtn}
                  >
                    {submitting ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={ms(17)} color="#fff" />
                        <Text style={styles.submitBtnText}>Submit Payout Request</Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              )}

              {/* Policy Notices from Whiteboard */}
              <View style={styles.policyNoticeBox}>
                <View style={styles.policyNoticeRow}>
                  <Text style={styles.policyBullet}>•</Text>
                  <Text style={styles.policyText}>
                    All payouts will be processed only after{' '}
                    <Text style={styles.policyUnderline}>verifying the amount.</Text>
                  </Text>
                </View>
                <View style={styles.policyNoticeRow}>
                  <Text style={styles.policyBullet}>•</Text>
                  <Text style={styles.policyText}>
                    Payout timeline :{' '}
                    <Text style={styles.policyHighlight}>{timelineRange}.</Text>
                  </Text>
                </View>
              </View>
            </View>

            {/* ─── Recent Requests Summary + Link to Full History Page ─── */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <Ionicons name="time" size={ms(16)} color="#A78BFA" />
              </View>
              <Text style={styles.sectionTitle}>Recent Payouts</Text>
              <TouchableOpacity
                onPress={() => router.push('/payout-history')}
                style={styles.viewAllBtn}
                activeOpacity={0.75}
              >
                <Text style={styles.viewAllText}>View History &amp; Updates →</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              {recentRequests.length === 0 ? (
                <TouchableOpacity
                  onPress={() => router.push('/payout-history')}
                  activeOpacity={0.75}
                  style={styles.emptyHistoryWrap}
                >
                  <Ionicons name="receipt-outline" size={ms(22)} color="#4B5563" />
                  <Text style={styles.emptyHistoryText}>
                    No payout requests yet. Tap &ldquo;View History &amp; Updates&rdquo; anytime to track statuses and admin messages.
                  </Text>
                </TouchableOpacity>
              ) : (
                recentRequests.slice(0, 3).map((r, idx) => {
                  const conf = PAYOUT_STATUS_CONFIG[r.status] || PAYOUT_STATUS_CONFIG.pending;
                  return (
                    <View key={String(r._id)}>
                      {idx > 0 && <View style={styles.rowDivider} />}
                      <TouchableOpacity
                        style={styles.historyRow}
                        activeOpacity={0.75}
                        onPress={() => router.push('/payout-history')}
                      >
                        <View style={[styles.historyIconWrap, { backgroundColor: conf.bg }]}>
                          <Ionicons name={conf.icon} size={ms(16)} color={conf.color} />
                        </View>
                        <View style={styles.historyInfo}>
                          <Text style={styles.historyAmount}>
                            {formatINR(r.amount)} {r.customerName ? `• ${r.customerName}` : ''}
                          </Text>
                          <Text style={styles.historyDate}>
                            {formatPayoutDate(r.createdAt)}
                            {r.transactionId ? ` • Ref: ${r.transactionId}` : ''}
                          </Text>
                          {!!r.listenerMessage && (
                            <Text style={styles.adminMsgPreview} numberOfLines={2}>
                              Admin: {r.listenerMessage}
                            </Text>
                          )}
                        </View>
                        <View style={[styles.historyBadge, { backgroundColor: conf.bg }]}>
                          <Text style={[styles.historyBadgeText, { color: conf.color }]}>{conf.label}</Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
        <View style={{ height: hp(5) }} />
      </ScrollView>

      <StatusPopup
        visible={popup.visible}
        type={popup.type}
        title={popup.title}
        message={popup.message}
        onClose={closePopup}
        onConfirm={popup.onConfirm}
        confirmText={popup.confirmText}
        messageAlign={popup.messageAlign || 'center'}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.4),
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: wp(1.5), flex: 1 },
  headerTitle: { fontSize: ms(18, 0.3), color: '#fff', fontFamily: 'Inter_700Bold' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: wp(2) },
  historyHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.2),
    paddingHorizontal: wp(2.8),
    paddingVertical: hp(0.75),
    borderRadius: wp(4),
    backgroundColor: 'rgba(168,85,247,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.35)',
  },
  historyHeaderBtnText: { color: '#E9D5FF', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_700Bold' },
  unreadHeaderDot: { width: wp(1.8), height: wp(1.8), borderRadius: wp(0.9), backgroundColor: '#22C55E' },
  refreshBtn: {
    width: wp(9.5),
    height: wp(9.5),
    borderRadius: wp(4.75),
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: wp(4), paddingTop: hp(0.5) },
  skeletonCard: {
    height: hp(15),
    borderRadius: wp(4),
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#1F1F1F',
    marginBottom: hp(2),
  },

  // Earnings Banner
  earningsCard: {
    borderRadius: wp(4.2),
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.35)',
    padding: wp(4),
    marginBottom: hp(2),
  },
  earningsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp(1.4),
    flexWrap: 'wrap',
    gap: wp(2),
  },
  earningsLockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1),
    paddingHorizontal: wp(2.4),
    paddingVertical: hp(0.4),
    borderRadius: wp(3),
    backgroundColor: 'rgba(52,211,153,0.12)',
  },
  earningsLockText: { color: '#34D399', fontSize: ms(10, 0.25), fontFamily: 'Inter_700Bold' },
  settledText: { color: '#9CA3AF', fontSize: ms(10.5, 0.25), fontFamily: 'Inter_500Medium' },
  metricsSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: wp(3.2),
    paddingVertical: hp(1.3),
    paddingHorizontal: wp(3),
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  metricBox: { flex: 1 },
  metricDivider: { width: 1, height: hp(4.5), backgroundColor: 'rgba(255,255,255,0.1)', marginHorizontal: wp(3) },
  metricLabel: { color: '#9CA3AF', fontSize: ms(11, 0.25), fontFamily: 'Inter_500Medium', marginBottom: hp(0.3) },
  metricValue: { color: '#fff', fontSize: ms(19, 0.25), fontFamily: 'Inter_900Black' },

  // Sections
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: wp(2.2), marginBottom: hp(1.2), marginTop: hp(0.5) },
  sectionIconWrap: {
    width: wp(7.5),
    height: wp(7.5),
    borderRadius: wp(2),
    backgroundColor: 'rgba(168,85,247,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { color: '#E5E7EB', fontSize: ms(15, 0.25), fontFamily: 'Inter_900Black', flex: 1 },
  viewAllBtn: { paddingVertical: hp(0.4) },
  viewAllText: { color: '#C084FC', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_700Bold' },

  card: {
    backgroundColor: '#141414',
    borderRadius: wp(4),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(4),
    marginBottom: hp(2),
  },
  fieldGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2.5),
    backgroundColor: '#0C0C10',
    borderRadius: wp(3),
    borderWidth: 1,
    borderColor: '#262626',
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.95),
    marginBottom: hp(1.1),
  },
  fieldIconWrap: { width: wp(6), alignItems: 'center', justifyContent: 'center' },
  fieldBody: { flex: 1 },
  fieldLabel: { color: '#9CA3AF', fontSize: ms(10.5, 0.25), fontFamily: 'Inter_500Medium', marginBottom: 2 },
  fieldInput: { color: '#fff', fontSize: ms(13.5, 0.25), fontFamily: 'Inter_600SemiBold', padding: 0, minHeight: hp(2.6) },

  optionalToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: hp(0.6),
    marginBottom: hp(0.6),
  },
  optionalToggleText: { color: '#9CA3AF', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_500Medium' },

  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2.8),
    paddingVertical: hp(1),
    paddingHorizontal: wp(2.5),
    borderRadius: wp(3),
    backgroundColor: 'rgba(139,92,246,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.2)',
    marginBottom: hp(1.4),
  },
  checkboxBox: {
    width: wp(5.2),
    height: wp(5.2),
    borderRadius: wp(1.3),
    borderWidth: 1.5,
    borderColor: '#6B7280',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: '#8B5CF6',
    borderColor: '#8B5CF6',
  },
  checkboxLabel: { color: '#fff', fontSize: ms(13, 0.25), fontFamily: 'Inter_700Bold' },
  checkboxSub: { color: '#9CA3AF', fontSize: ms(10.5, 0.25), fontFamily: 'Inter_400Regular' },

  rowDivider: { height: 1, backgroundColor: '#1F1F1F', marginVertical: hp(0.4) },

  thresholdBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
    marginTop: hp(1),
    marginBottom: hp(1.2),
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.85),
    borderRadius: wp(3),
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.38)',
  },
  thresholdText: { color: '#FCA5A5', fontSize: ms(12, 0.25), fontFamily: 'Inter_700Bold', flex: 1 },

  amountFieldLabel: { color: '#D1D5DB', fontSize: ms(12, 0.25), fontFamily: 'Inter_600SemiBold', marginBottom: hp(0.6) },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0C0C10',
    borderWidth: 1.2,
    borderColor: 'rgba(168,85,247,0.45)',
    borderRadius: wp(3),
    paddingHorizontal: wp(3.5),
    marginBottom: hp(1),
  },
  amountPrefix: { color: '#A78BFA', fontSize: ms(20, 0.25), fontFamily: 'Inter_700Bold', marginRight: wp(1.5) },
  amountInput: {
    flex: 1,
    color: '#fff',
    fontSize: ms(18, 0.25),
    fontFamily: 'Inter_700Bold',
    paddingVertical: hp(1.3),
    padding: 0,
  },

  quickChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: wp(2), marginBottom: hp(1.2) },
  quickChip: {
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.7),
    borderRadius: wp(2.2),
    backgroundColor: '#1F1F1F',
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  quickChipMax: { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.4)' },
  quickChipText: { color: '#D1D5DB', fontSize: ms(11, 0.25), fontFamily: 'Inter_700Bold' },
  quickChipTextMax: { color: '#34D399' },

  tdsPreview: {
    backgroundColor: 'rgba(251,191,36,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.28)',
    borderRadius: wp(3),
    padding: wp(3.2),
    marginBottom: hp(1.3),
  },
  tdsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: hp(0.4) },
  tdsRowLabel: { color: '#9CA3AF', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_400Regular' },
  tdsRowValue: { color: '#E5E7EB', fontSize: ms(12.5, 0.25), fontFamily: 'Inter_700Bold' },
  tdsRowNet: { marginTop: hp(0.4), paddingTop: hp(0.7), borderTopWidth: 1, borderTopColor: 'rgba(251,191,36,0.22)' },
  tdsRowNetLabel: { color: '#fff', fontSize: ms(12.5, 0.25), fontFamily: 'Inter_700Bold' },
  tdsRowNetValue: { color: '#34D399', fontSize: ms(15, 0.25), fontFamily: 'Inter_900Black' },

  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2.5),
    backgroundColor: 'rgba(245,158,11,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    borderRadius: wp(3),
    padding: wp(3.2),
  },
  pendingBannerText: { flex: 1, color: '#FBBF24', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_500Medium', lineHeight: ms(16, 0.25) },

  submitBtnWrap: { borderRadius: wp(3.5), overflow: 'hidden', marginTop: hp(0.5) },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp(2),
    paddingVertical: hp(1.75),
  },
  submitBtnText: { color: '#fff', fontSize: ms(14.5, 0.25), fontFamily: 'Inter_900Black' },

  policyNoticeBox: {
    marginTop: hp(1.6),
    padding: wp(3.2),
    borderRadius: wp(3),
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: '#262626',
    gap: hp(0.7),
  },
  policyNoticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: wp(2) },
  policyBullet: { color: '#FCA5A5', fontSize: ms(14, 0.25), lineHeight: ms(18, 0.25) },
  policyText: { flex: 1, color: '#D1D5DB', fontSize: ms(12, 0.25), fontFamily: 'Inter_500Medium', lineHeight: ms(17.5, 0.25) },
  policyUnderline: { color: '#FCA5A5', fontFamily: 'Inter_700Bold', textDecorationLine: 'underline' },
  policyHighlight: { color: '#F87171', fontFamily: 'Inter_700Bold', textDecorationLine: 'underline' },

  emptyHistoryWrap: { alignItems: 'center', gap: hp(0.9), paddingVertical: hp(2), paddingHorizontal: wp(3) },
  emptyHistoryText: { color: '#9CA3AF', fontSize: ms(12, 0.25), textAlign: 'center', lineHeight: ms(17, 0.25) },

  historyRow: { flexDirection: 'row', alignItems: 'center', gap: wp(2.5), paddingVertical: hp(1.1) },
  historyIconWrap: { width: wp(9), height: wp(9), borderRadius: wp(2.5), alignItems: 'center', justifyContent: 'center' },
  historyInfo: { flex: 1 },
  historyAmount: { color: '#fff', fontSize: ms(13.5, 0.25), fontFamily: 'Inter_700Bold' },
  historyDate: { color: '#9CA3AF', fontSize: ms(10.5, 0.25), fontFamily: 'Inter_400Regular', marginTop: 2 },
  adminMsgPreview: { color: '#C084FC', fontSize: ms(11, 0.25), fontFamily: 'Inter_600SemiBold', marginTop: 3 },
  historyBadge: { paddingHorizontal: wp(2.3), paddingVertical: hp(0.45), borderRadius: wp(1.5) },
  historyBadgeText: { fontSize: ms(10, 0.25), fontFamily: 'Inter_700Bold' },
});
