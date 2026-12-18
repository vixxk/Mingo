import { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  DeviceEventEmitter,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { hp, wp, ms } from '../../utils/responsive';
import { payoutAPI, notificationAPI } from '../../utils/api';
import {
  PAYOUT_STATUS_CONFIG,
  formatINR,
  maskAccountNumber,
  formatCreditTimeline,
  formatPayoutDate,
  formatTimeAgo,
  getUpdateIconConfig,
} from '../../utils/payoutHelpers';
import StatusPopup from '../../components/shared/StatusPopup';

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'paid', label: 'Paid' },
  { key: 'on_hold', label: 'On Hold' },
  { key: 'rejected', label: 'Rejected' },
];

export default function PayoutHistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'updates'
  const [statusFilter, setStatusFilter] = useState('all');
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedTxKey, setCopiedTxKey] = useState(null);

  const handleCopyRefId = async (txId, key) => {
    if (!txId) return;
    await Clipboard.setStringAsync(String(txId));
    setCopiedTxKey(key);
    setTimeout(() => {
      setCopiedTxKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const [popup, setPopup] = useState({ visible: false, type: 'info', title: '', message: '' });

  const loadAll = useCallback(async (filterVal = statusFilter) => {
    try {
      const [reqRes, notifRes] = await Promise.all([
        payoutAPI.getRequests(1, 50, filterVal),
        payoutAPI.getNotifications(30),
      ]);
      setRequests(reqRes?.data?.requests || []);
      setNotifications(notifRes?.data?.notifications || []);
    } catch (err) {
      console.log('Payout history load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useFocusEffect(
    useCallback(() => {
      loadAll(statusFilter);
    }, [loadAll, statusFilter])
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('payoutNotificationReceived', () => {
      loadAll(statusFilter);
    });
    return () => sub.remove();
  }, [loadAll, statusFilter]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll(statusFilter);
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (n) => {
    if (!n.isRead) {
      try {
        await notificationAPI.markAsRead(n._id);
        setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      } catch (err) {
        console.log('Mark notification read error:', err);
      }
    }
    setPopup({
      visible: true,
      type: n.status === 'rejected' ? 'error' : n.status === 'paid' ? 'success' : 'info',
      title: n.title || 'Payout Update',
      message: n.body || '',
    });
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      await payoutAPI.markAllNotificationsRead();
      setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
    } catch (err) {
      console.log('Mark all read error:', err);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={wp(6)} color="#fff" />
          <Text style={styles.headerTitle}>Payout History</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.newReqBtn}
          onPress={() => router.push('/payout')}
          activeOpacity={0.8}
        >
          <Ionicons name="add-circle-outline" size={ms(15)} color="#34D399" />
          <Text style={styles.newReqText}>Withdraw</Text>
        </TouchableOpacity>
      </View>

      {/* Main Mode Tabs */}
      <View style={styles.modeTabsRow}>
        <TouchableOpacity
          style={[styles.modeTab, activeTab === 'requests' && styles.modeTabActive]}
          onPress={() => setActiveTab('requests')}
          activeOpacity={0.8}
        >
          <Text style={[styles.modeTabText, activeTab === 'requests' && styles.modeTabTextActive]}>
            Requests ({requests.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeTab, activeTab === 'updates' && styles.modeTabActive]}
          onPress={() => setActiveTab('updates')}
          activeOpacity={0.8}
        >
          <Text style={[styles.modeTabText, activeTab === 'updates' && styles.modeTabTextActive]}>
            Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'requests' && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsScroll}
          style={styles.filterChipsBar}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => {
                  setStatusFilter(f.key);
                  setLoading(true);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {activeTab === 'updates' && unreadCount > 0 && (
        <View style={styles.markAllRow}>
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn} activeOpacity={0.75}>
            <Text style={styles.markAllText}>Mark all notifications read</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#A78BFA" colors={['#A78BFA']} />
        }
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#A78BFA" />
          </View>
        ) : activeTab === 'requests' ? (
          requests.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={ms(34)} color="#4B5563" />
              <Text style={styles.emptyTitle}>No payout requests</Text>
              <Text style={styles.emptySub}>
                Your withdrawal requests and payment receipts will appear here once submitted.
              </Text>
            </View>
          ) : (
            requests.map((r) => {
              const conf = PAYOUT_STATUS_CONFIG[r.status] || PAYOUT_STATUS_CONFIG.pending;
              return (
                <View key={String(r._id)} style={styles.requestCard}>
                  <View style={styles.reqTopRow}>
                    <View style={styles.reqLeftTop}>
                      <View style={[styles.reqIconWrap, { backgroundColor: conf.bg }]}>
                        <Ionicons name={conf.icon} size={ms(18)} color={conf.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reqAmount}>{formatINR(r.amount, true)}</Text>
                        <Text style={styles.reqDate}>
                          Requested on {formatPayoutDate(r.createdAt)}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: conf.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: conf.color }]}>{conf.label}</Text>
                    </View>
                  </View>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Customer Name</Text>
                      <Text style={styles.metaVal}>{r.customerName || '—'}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Account / IFSC</Text>
                      <Text style={styles.metaVal}>
                        {maskAccountNumber(r.accountNumber)} {r.ifscCode ? `• ${r.ifscCode}` : ''}
                      </Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Net After TDS ({r.tdsRate || 0}%)</Text>
                      <Text style={[styles.metaVal, { color: '#34D399' }]}>
                        {formatINR(r.netAmount || r.amount, true)}
                      </Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Text style={styles.metaLabel}>Timeline</Text>
                      <Text style={[styles.metaVal, { color: '#60A5FA' }]}>
                        {formatCreditTimeline(r.creditDaysMin, r.creditDaysMax)}
                      </Text>
                    </View>
                  </View>

                  {!!r.transactionId && (
                    <View style={styles.txStrip}>
                      <View style={styles.txStripLeft}>
                        <Ionicons name="checkmark-done" size={ms(14)} color="#34D399" />
                        <Text style={styles.txStripText} numberOfLines={1} ellipsizeMode="middle">
                          UTR / Reference ID: {r.transactionId}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.copyRefBtn}
                        onPress={() => handleCopyRefId(r.transactionId, r._id || r.transactionId)}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name={copiedTxKey === (r._id || r.transactionId) ? 'checkmark' : 'copy-outline'}
                          size={ms(13)}
                          color="#34D399"
                        />
                        <Text style={styles.copyRefText}>
                          {copiedTxKey === (r._id || r.transactionId) ? 'Copied' : 'Copy'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {r.paidAt && (
                    <Text style={styles.paidOnText}>Payment Done on {formatPayoutDate(r.paidAt)}</Text>
                  )}

                  {!!r.listenerMessage && (
                    <View style={styles.messageBox}>
                      <View style={styles.messageHeader}>
                        <Ionicons name="chatbubble-ellipses-outline" size={ms(14)} color="#C084FC" />
                        <Text style={styles.messageTitle}>Message from Admin</Text>
                      </View>
                      <Text style={styles.messageBody}>{r.listenerMessage}</Text>
                    </View>
                  )}
                </View>
              );
            })
          )
        ) : notifications.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="notifications-off-outline" size={ms(34)} color="#4B5563" />
            <Text style={styles.emptyTitle}>No payout notifications yet</Text>
            <Text style={styles.emptySub}>
              Updates about amount verification, approvals, completed payments, and admin messages appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.notifCardWrap}>
            {notifications.map((n, idx) => {
              const conf = getUpdateIconConfig(n.status);
              return (
                <TouchableOpacity
                  key={String(n._id)}
                  onPress={() => handleMarkRead(n)}
                  activeOpacity={0.75}
                  style={[styles.notifRow, idx > 0 && styles.notifBorder]}
                >
                  <View style={[styles.notifIcon, { backgroundColor: conf.bg }]}>
                    <Ionicons name={conf.icon} size={ms(16)} color={conf.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.notifTopRow}>
                      <Text style={[styles.notifTitle, !n.isRead && { color: '#fff', fontFamily: 'Inter_700Bold' }]}>
                        {n.title}
                      </Text>
                      <Text style={styles.notifTime}>{formatTimeAgo(n.createdAt)}</Text>
                    </View>
                    <Text style={styles.notifBody}>{n.body}</Text>
                  </View>
                  {!n.isRead && <View style={styles.unreadDot} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        <View style={{ height: hp(5) }} />
      </ScrollView>

      <StatusPopup
        visible={popup.visible}
        type={popup.type}
        title={popup.title}
        message={popup.message}
        onClose={() => setPopup((p) => ({ ...p, visible: false }))}
      />
    </View>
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
  newReqBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.2),
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.75),
    borderRadius: wp(4),
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
  },
  newReqText: { color: '#34D399', fontSize: ms(12, 0.25), fontFamily: 'Inter_700Bold' },

  modeTabsRow: {
    flexDirection: 'row',
    marginHorizontal: wp(4),
    marginBottom: hp(1.2),
    backgroundColor: '#121218',
    borderRadius: wp(3.5),
    padding: wp(1),
    borderWidth: 1,
    borderColor: '#1F1F2E',
  },
  modeTab: {
    flex: 1,
    paddingVertical: hp(1),
    borderRadius: wp(2.8),
    alignItems: 'center',
  },
  modeTabActive: { backgroundColor: '#7C3AED' },
  modeTabText: { color: '#9CA3AF', fontSize: ms(12.5, 0.25), fontFamily: 'Inter_700Bold' },
  modeTabTextActive: { color: '#fff' },

  filterChipsBar: { maxHeight: hp(5.2), marginBottom: hp(1) },
  filterChipsScroll: { paddingHorizontal: wp(4), gap: wp(2), alignItems: 'center' },
  filterChip: {
    paddingHorizontal: wp(3.4),
    paddingVertical: hp(0.7),
    borderRadius: 999,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#262630',
  },
  filterChipActive: { backgroundColor: 'rgba(139,92,246,0.2)', borderColor: '#8B5CF6' },
  filterChipText: { color: '#9CA3AF', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_600SemiBold' },
  filterChipTextActive: { color: '#E9D5FF' },

  markAllRow: { paddingHorizontal: wp(4), marginBottom: hp(1), alignItems: 'flex-end' },
  markAllBtn: {
    paddingHorizontal: wp(3),
    paddingVertical: hp(0.6),
    borderRadius: wp(2),
    backgroundColor: 'rgba(168,85,247,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.3)',
  },
  markAllText: { color: '#C084FC', fontSize: ms(11, 0.25), fontFamily: 'Inter_700Bold' },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: wp(4), paddingTop: hp(0.5) },
  centerBox: { paddingVertical: hp(10), alignItems: 'center' },

  emptyCard: {
    backgroundColor: '#141414',
    borderRadius: wp(4),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(6),
    alignItems: 'center',
    gap: hp(1),
    marginTop: hp(2),
  },
  emptyTitle: { color: '#fff', fontSize: ms(15, 0.25), fontFamily: 'Inter_700Bold' },
  emptySub: { color: '#9CA3AF', fontSize: ms(12, 0.25), textAlign: 'center', lineHeight: ms(17.5, 0.25) },

  requestCard: {
    backgroundColor: '#141414',
    borderRadius: wp(4),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    padding: wp(4),
    marginBottom: hp(1.4),
    gap: hp(1.1),
  },
  reqTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: wp(2) },
  reqLeftTop: { flexDirection: 'row', alignItems: 'center', gap: wp(2.5), flex: 1 },
  reqIconWrap: { width: wp(9.5), height: wp(9.5), borderRadius: wp(2.8), alignItems: 'center', justifyContent: 'center' },
  reqAmount: { color: '#fff', fontSize: ms(16, 0.25), fontFamily: 'Inter_900Black' },
  reqDate: { color: '#9CA3AF', fontSize: ms(11, 0.25), fontFamily: 'Inter_400Regular' },
  statusBadge: { paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: wp(2) },
  statusBadgeText: { fontSize: ms(10.5, 0.25), fontFamily: 'Inter_700Bold' },

  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp(2.5),
    paddingTop: hp(0.8),
    borderTopWidth: 1,
    borderTopColor: '#1F1F1F',
  },
  metaItem: { width: '47%' },
  metaLabel: { color: '#6B7280', fontSize: ms(10, 0.25), fontFamily: 'Inter_500Medium' },
  metaVal: { color: '#E5E7EB', fontSize: ms(12, 0.25), fontFamily: 'Inter_700Bold', marginTop: 1 },

  txStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: wp(2),
    backgroundColor: 'rgba(16,185,129,0.1)',
    borderRadius: wp(2.2),
    paddingHorizontal: wp(2.8),
    paddingVertical: hp(0.65),
  },
  txStripLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.5),
  },
  txStripText: { color: '#34D399', fontSize: ms(11.5, 0.25), fontFamily: 'Inter_700Bold', flexShrink: 1 },
  copyRefBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1),
    paddingHorizontal: wp(2.2),
    paddingVertical: hp(0.4),
    borderRadius: wp(1.6),
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.35)',
  },
  copyRefText: { color: '#34D399', fontSize: ms(10.5, 0.25), fontFamily: 'Inter_700Bold' },
  paidOnText: { color: '#9CA3AF', fontSize: ms(11, 0.25), fontFamily: 'Inter_500Medium' },

  messageBox: {
    backgroundColor: 'rgba(139,92,246,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.3)',
    borderRadius: wp(2.8),
    padding: wp(2.8),
  },
  messageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.6),
    marginBottom: 4,
  },
  messageTitle: { color: '#DDD6FE', fontSize: ms(11, 0.25), fontFamily: 'Inter_700Bold' },
  messageBody: { color: '#F3F4F6', fontSize: ms(12, 0.25), fontFamily: 'Inter_400Regular', lineHeight: ms(17, 0.25) },

  notifCardWrap: {
    backgroundColor: '#141414',
    borderRadius: wp(4),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    paddingHorizontal: wp(3.5),
  },
  notifRow: { flexDirection: 'row', alignItems: 'flex-start', gap: wp(2.5), paddingVertical: hp(1.4) },
  notifBorder: { borderTopWidth: 1, borderTopColor: '#1F1F1F' },
  notifIcon: { width: wp(8.8), height: wp(8.8), borderRadius: wp(2.5), alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  notifTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: wp(2), marginBottom: 2 },
  notifTitle: { color: '#D1D5DB', fontSize: ms(12.5, 0.25), fontFamily: 'Inter_600SemiBold', flex: 1 },
  notifTime: { color: '#6B7280', fontSize: ms(10, 0.25) },
  notifBody: { color: '#9CA3AF', fontSize: ms(11.5, 0.25), lineHeight: ms(16.5, 0.25) },
  unreadDot: { width: wp(2), height: wp(2), borderRadius: wp(1), backgroundColor: '#8B5CF6', marginTop: hp(0.8) },
});

