import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  Modal,
  Pressable,
  Animated,
  AppState,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ms, s, vs, hp, wp, SCREEN_WIDTH } from '../../utils/responsive';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authAPI } from '../../utils/api';
import LogoutPopup from '../../components/shared/LogoutPopup';
import ToastNotification from '../../components/shared/ToastNotification';

const INFO_CARDS = [
  {
    icon: 'person-outline',
    iconBg: 'rgba(239, 68, 68, 0.15)',
    iconColor: '#FCA5A5',
    title: 'Use the app as a User',
    description: 'You can continue using all features as a regular user while waiting.',
  },
  {
    icon: 'shield-checkmark-outline',
    iconBg: 'rgba(249, 115, 22, 0.15)',
    iconColor: '#FB923C',
    title: "We're reviewing your details",
    description: "We'll review your profile and your listener account is approved.",
  },
  {
    icon: 'notifications-outline',
    iconBg: 'rgba(248, 113, 113, 0.15)',
    iconColor: '#F87171',
    title: 'Check your notifications',
    description: 'You will receive an update once the review is complete.',
  },
];

const StatusChangePopup = ({ visible, type, reason, onClose }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 8, useNativeDriver: true }),
      ]).start();
    } else {
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.8);
    }
  }, [visible]);

  const isApproved = type === 'approved';
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';
  const title = isApproved ? 'Congratulations! 🎉' : 'Application Update';
  const message = isApproved
    ? 'Your listener application has been approved! You can now start taking calls and earning.'
    : 'Your listener application was not approved at this time. Please check your profile for details.';
  const buttonColor = isApproved ? '#22C55E' : '#EF4444';

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent>
      <View style={styles.popupOverlay}>
        <Animated.View
          style={[
            styles.popupContent,
            { opacity: fadeAnim, transform: [{ scale: scaleAnim }] },
          ]}
        >
          <LinearGradient
            colors={isApproved ? ['#062B1E', '#0B1D16', '#0C0C0C'] : ['#450A0A', '#1F0606', '#0C0C0C']}
            style={[
              styles.popupGradient,
              { borderColor: isApproved ? 'rgba(34, 197, 94, 0.32)' : 'rgba(239, 68, 68, 0.32)' },
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
          >
            <View style={[styles.popupIconCircle, { backgroundColor: isApproved ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)' }]}>
              <Ionicons
                name={isApproved ? 'checkmark-circle' : 'close-circle'}
                size={hp(6)}
                color={isApproved ? '#22C55E' : '#EF4444'}
              />
            </View>
            <Text style={styles.popupTitle}>{title}</Text>
            <Text style={[styles.popupMessage, !isApproved && cleanReason && { marginBottom: vs(14) }]}>
              {message}
            </Text>
            {!isApproved && cleanReason ? (
              <View style={styles.popupReasonBox}>
                <View style={styles.popupReasonHeader}>
                  <Ionicons name="chatbox-ellipses-outline" size={ms(13)} color="#FCA5A5" />
                  <Text style={styles.popupReasonLabel}>Reason from Reviewer</Text>
                </View>
                <Text style={styles.popupReasonText}>{cleanReason}</Text>
              </View>
            ) : null}
            <TouchableOpacity
              style={[styles.popupButton, { backgroundColor: buttonColor }]}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={styles.popupButtonText}>
                {isApproved ? 'Start Taking Calls' : 'Got it'}
              </Text>
            </TouchableOpacity>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
};

export default function ListenerPendingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [showLogoutPopup, setShowLogoutPopup] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [submittedDate, setSubmittedDate] = useState(null);
  const [showSubmittedPopover, setShowSubmittedPopover] = useState(false);
  const [popoverTop, setPopoverTop] = useState(hp(34));
  const [statusPopup, setStatusPopup] = useState({ visible: false, type: null, reason: '' });
  // Manual refresh — spins the top-right icon while a status check is running.
  const [refreshing, setRefreshing] = useState(false);

  const statusCardRef = useRef(null);

  const hourglassRotate = useRef(new Animated.Value(0)).current;
  const refreshSpin = useRef(new Animated.Value(0)).current;
  const popoverAnim = useRef(new Animated.Value(0)).current;
  const hourglassRotation = hourglassRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    if (!showSubmittedPopover) return;
    popoverAnim.setValue(0);
    Animated.spring(popoverAnim, {
      toValue: 1,
      tension: 120,
      friction: 12,
      useNativeDriver: true,
    }).start();
  }, [showSubmittedPopover, popoverAnim]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(hourglassRotate, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    animation.start();
    return () => animation.stop();
  }, [hourglassRotate]);

  // Spins the refresh icon while a manual status check is in flight.
  const refreshSpinRotation = refreshSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  useEffect(() => {
    if (refreshing) {
      const anim = Animated.loop(
        Animated.timing(refreshSpin, {
          toValue: 1,
          duration: 900,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      anim.start();
      return () => anim.stop();
    }
    refreshSpin.setValue(0);
  }, [refreshing, refreshSpin]);

  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  // Poll for status changes via API (backend SSE only broadcasts online/offline, not application status)
  const pollStatus = useCallback(async () => {
    try {
      const res = await authAPI.me();
      if (res?.data) {
        const user = res.data;
        const newStatus = user.listener?.status;
        // Persist the latest profile so the header name/avatar stay fresh too.
        await AsyncStorage.setItem('user', JSON.stringify(user));
        // Refresh the displayed "Submitted On" date from the listener application timestamp (never user signup date).
        const submittedTs = user.listener?.submittedAt || user.listener?.updatedAt || user.listener?.createdAt;
        if (submittedTs) {
          setSubmittedDate(new Date(submittedTs));
        }
        if (newStatus === 'approved' || newStatus === 'rejected') {
          await AsyncStorage.setItem('listenerStatus', newStatus);
          setStatusPopup({
            visible: true,
            type: newStatus,
            reason: (user.listener?.rejectionReason || '').trim(),
          });
        }
      }
    } catch (err) {
      console.log('[ListenerPending] Poll error:', err.message);
    }
  }, []);

  // Manual refresh (top-right button) — re-checks the application status now.
  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await pollStatus();
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, pollStatus]);

  // Poll immediately on mount, on app foreground, and every 30 seconds
  useEffect(() => {
    pollStatus();
    const interval = setInterval(pollStatus, 30000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') pollStatus();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [pollStatus]);

  useEffect(() => {
    const loadUserInfo = async () => {
      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          const submittedTs = user.listener?.submittedAt || user.listener?.updatedAt || user.listener?.createdAt;
          if (submittedTs) {
            setSubmittedDate(new Date(submittedTs));
          }
        }
      } catch (e) {
        console.log('Error loading user info:', e);
      } finally {
        setLoading(false);
      }
    };
    loadUserInfo();
  }, []);

  const params = useLocalSearchParams();
  const fromProfile = params?.fromProfile === 'true';

  useEffect(() => {
    const backAction = () => {
      if (fromProfile) {
        router.replace('/(tabs)/profile');
        return true;
      }
      setShowLogoutPopup(true);
      return true;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [fromProfile]);

  const statusPopupTypeRef = useRef(null);

  const handleStatusPopupClose = async () => {
    const currentType = statusPopupTypeRef.current;
    setStatusPopup({ visible: false, type: null, reason: '' });
    if (currentType === 'approved') {
      router.replace('/(listener)');
    } else {
      router.replace('/(auth)/verification-failed');
    }
  };

  useEffect(() => {
    statusPopupTypeRef.current = statusPopup.type;
  }, [statusPopup.type]);

  const handleUseAppAsUser = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        const updatedUser = { ...user, role: 'USER' };
        await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
        await AsyncStorage.setItem('listenerStatus', 'user');
        await AsyncStorage.setItem('useAppAsUser', 'true');
        router.replace('/(tabs)');
      }
    } catch (err) {
      showToast('Failed to switch role.', 'error');
    }
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await AsyncStorage.multiRemove(['userToken', 'token', 'user', 'listenerStatus', 'isAdmin', 'userGender', 'userAvatarIndex', 'userName']);
      try { await authAPI.logout(); } catch (apiErr) {}
      setShowLogoutPopup(false);
      setTimeout(() => router.replace('/welcome'), 300);
    } catch (err) {
      showToast('Failed to logout.', 'error');
      setShowLogoutPopup(false);
    } finally {
      setLoggingOut(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    const options = { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true };
    return date.toLocaleDateString('en-US', options);
  };

  const formatFullDate = (date) => {
    if (!date) return 'Not available';
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatFullTime = (date) => {
    if (!date) return '—';
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const handleSubmittedPress = () => {
    if (statusCardRef.current?.measureInWindow) {
      statusCardRef.current.measureInWindow((_x, y, _w, h) => {
        if (typeof y === 'number' && typeof h === 'number') {
          setPopoverTop(y + h + vs(6));
        }
        setShowSubmittedPopover(true);
      });
    } else {
      setShowSubmittedPopover(true);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <LinearGradient
        colors={['transparent', '#1A0000', '#4A0000']}
        locations={[0, 0.6, 1]}
        style={styles.bgGradient}
      />

      {/* Refresh button — top right. Re-checks the application status now
          instead of waiting for the 30s auto-poll. Spins while in flight. */}
      <TouchableOpacity
        style={[styles.refreshButton, { top: insets.top + vs(8) }]}
        onPress={handleRefresh}
        activeOpacity={0.7}
        disabled={refreshing}
        accessibilityLabel="Refresh application status"
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Animated.View style={{ transform: [{ rotate: refreshSpinRotation }] }}>
          <Ionicons name="refresh" size={wp(5.5)} color={refreshing ? '#F87171' : '#FCA5A5'} />
        </Animated.View>
      </TouchableOpacity>

      <View
        style={[styles.scrollView, styles.scrollContent, { paddingTop: insets.top }]}
      >
        {/* Hourglass Icon */}
        <View style={styles.iconContainer}>
          <View style={styles.iconCircle}>
            <Animated.View style={[styles.hourglassWrap, { transform: [{ rotate: hourglassRotation }] }]}>
              <Ionicons name="hourglass-outline" size={hp(5)} color="#F87171" />
            </Animated.View>
          </View>
        </View>

        {/* Title */}
        <Text style={styles.title}>Listener Application Pending</Text>

        {/* Description */}
        <Text style={styles.description}>
          Thank you for applying to become a Listener.{'\n'}
          Our team is reviewing your application.{'\n'}
          This usually takes{' '}
          <Text style={styles.descriptionHighlight}>1–2 business days</Text>.
        </Text>

        {/* Status Cards */}
        <View ref={statusCardRef} collapsable={false} style={styles.statusCard}>
          <View style={styles.statusItem}>
            <View style={styles.statusIconWrap}>
              <Ionicons name="document-text-outline" size={wp(5)} color="#FCA5A5" />
            </View>
            <View style={styles.statusTextWrap}>
              <Text style={styles.statusLabel}>Application Status</Text>
              <Text style={[styles.statusValue, styles.statusValueReview]} numberOfLines={1}>Under Review</Text>
            </View>
          </View>
          <View style={styles.statusDivider} />
          <TouchableOpacity
            style={styles.statusItem}
            onPress={handleSubmittedPress}
            activeOpacity={0.75}
            accessibilityLabel="Show full submitted date and time"
          >
            <View style={styles.statusIconWrap}>
              <Ionicons name="calendar-outline" size={wp(5)} color="#F87171" />
            </View>
            <View style={styles.statusTextWrap}>
              <View style={styles.statusLabelRow}>
                <Text style={styles.statusLabel}>Submitted On</Text>
                <Ionicons name="information-circle-outline" size={ms(11)} color="#6B7280" />
              </View>
              <Text style={styles.statusValue} numberOfLines={1}>{formatDate(submittedDate)}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Info Cards */}
        <View style={styles.infoCardsContainer}>
          {INFO_CARDS.map((card, index) => (
            <View key={index} style={styles.infoCard}>
              <View style={[styles.infoIconCircle, { backgroundColor: card.iconBg }]}>
                <Ionicons name={card.icon} size={wp(5)} color={card.iconColor} />
              </View>
              <View style={styles.infoTextWrap}>
                <Text style={styles.infoTitle}>{card.title}</Text>
                <Text style={styles.infoDescription}>{card.description}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Bottom Buttons */}
      <View style={[styles.bottomContainer, { paddingBottom: insets.bottom + vs(16) }]}>
        <TouchableOpacity style={styles.useAppButton} onPress={handleUseAppAsUser} activeOpacity={0.8}>
          <Ionicons name="person-outline" size={wp(4.5)} color="#fff" />
          <Text style={styles.useAppButtonText}>Use App as User</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBottomBtn} onPress={() => setShowLogoutPopup(true)} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={wp(4.5)} color="#EF4444" />
          <Text style={styles.logoutBottomLink}>Log Out</Text>
        </TouchableOpacity>
      </View>

      <LogoutPopup visible={showLogoutPopup} onCancel={() => setShowLogoutPopup(false)} onConfirm={confirmLogout} loading={loggingOut} />
      <ToastNotification visible={toast.visible} message={toast.message} type={toast.type} onDismiss={() => setToast(prev => ({ ...prev, visible: false }))} />
      <StatusChangePopup
        visible={statusPopup.visible}
        type={statusPopup.type}
        reason={statusPopup.reason}
        onClose={handleStatusPopupClose}
      />

      <Modal
        transparent
        visible={showSubmittedPopover}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowSubmittedPopover(false)}
      >
        <Pressable style={styles.popoverBackdrop} onPress={() => setShowSubmittedPopover(false)}>
          <Animated.View
            style={[
              styles.submittedPopoverOuter,
              {
                top: popoverTop,
                right: wp(5),
                opacity: popoverAnim,
                transform: [
                  {
                    translateY: popoverAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-vs(6), 0],
                    }),
                  },
                  {
                    scale: popoverAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <Pressable onPress={() => setShowSubmittedPopover(false)}>
              <LinearGradient
                colors={['#260909', '#160606', '#0D0D0D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.submittedPopover}
              >
                <View style={styles.popoverHeader}>
                  <View style={styles.popoverTitleWrap}>
                    <View style={styles.popoverDot} />
                    <Text style={styles.popoverHeading}>Submitted On</Text>
                  </View>
                  <View style={styles.popoverClosePill}>
                    <Ionicons name="close" size={ms(11)} color="#FCA5A5" />
                  </View>
                </View>

                <View style={styles.popoverDivider} />

                <View style={styles.popoverBodyCard}>
                  <View style={styles.popoverRow}>
                    <View style={styles.popoverIconWrap}>
                      <Ionicons name="calendar-outline" size={ms(14)} color="#F87171" />
                    </View>
                    <View style={styles.popoverTextCol}>
                      <Text style={styles.popoverFieldLabel}>Date</Text>
                      <Text style={styles.popoverValue}>{formatFullDate(submittedDate)}</Text>
                    </View>
                  </View>

                  <View style={styles.popoverRowDivider} />

                  <View style={styles.popoverRow}>
                    <View style={styles.popoverIconWrap}>
                      <Ionicons name="time-outline" size={ms(14)} color="#FCA5A5" />
                    </View>
                    <View style={styles.popoverTextCol}>
                      <Text style={styles.popoverFieldLabel}>Time</Text>
                      <Text style={styles.popoverValue}>{formatFullTime(submittedDate)}</Text>
                    </View>
                  </View>
                </View>
              </LinearGradient>
              <View style={styles.popoverCaret} />
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  bgGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: hp(45),
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp(5),
    paddingBottom: vs(150),
    alignItems: 'center',
  },
  iconContainer: {
    width: hp(12),
    height: hp(12),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: vs(16),
  },
  iconCircle: {
    width: hp(10),
    height: hp(10),
    borderRadius: hp(5),
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  hourglassWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: ms(22),
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginBottom: vs(12),
  },
  description: {
    fontSize: ms(14),
    fontFamily: 'Inter_400Regular',
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: ms(22),
    marginBottom: vs(16),
    paddingHorizontal: wp(5),
  },
  descriptionHighlight: {
    color: '#FACC15',
    fontFamily: 'Inter_700Bold',
  },
  statusCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141414',
    borderRadius: 14,
    paddingVertical: wp(2),
    paddingHorizontal: wp(3),
    marginBottom: vs(16),
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  statusItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIconWrap: {
    width: wp(8),
    height: wp(8),
    borderRadius: wp(4),
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: wp(2),
  },
  statusTextWrap: {
    flex: 1,
  },
  statusLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(4),
    marginBottom: 1,
  },
  statusLabel: {
    fontSize: ms(10),
    fontFamily: 'Inter_400Regular',
    color: '#9CA3AF',
  },
  statusValue: {
    fontSize: ms(11.5),
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  statusValueReview: {
    color: '#FACC15',
    fontFamily: 'Inter_700Bold',
  },
  statusDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#1F1F1F',
    marginHorizontal: wp(2),
  },
  infoCardsContainer: {
    width: '100%',
    gap: vs(12),
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141414',
    borderRadius: 16,
    padding: wp(4),
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  infoIconCircle: {
    width: wp(11),
    height: wp(11),
    borderRadius: wp(5.5),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: wp(3),
  },
  infoTextWrap: {
    flex: 1,
  },
  infoTitle: {
    fontSize: ms(14),
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
    marginBottom: 2,
  },
  infoDescription: {
    fontSize: ms(12),
    fontFamily: 'Inter_400Regular',
    color: '#9CA3AF',
    lineHeight: ms(16),
  },
  refreshButton: {
    position: 'absolute',
    right: wp(4),
    width: wp(10),
    height: wp(10),
    borderRadius: wp(5),
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: wp(5),
    paddingTop: vs(12),
  },
  useAppButton: {
    width: '100%',
    height: vs(52),
    borderRadius: 26,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp(2),
    marginBottom: vs(12),
  },
  useAppButtonText: {
    fontSize: ms(16),
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: '#fff',
  },
  logoutBottomBtn: {
    width: '100%',
    height: vs(48),
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp(2),
  },
  logoutBottomLink: {
    fontSize: ms(14),
    fontFamily: 'Inter_600SemiBold',
    color: '#FCA5A5',
  },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(6),
  },
  popupContent: {
    width: '100%',
    maxWidth: wp(90),
  },
  popupGradient: {
    borderRadius: ms(22),
    padding: wp(6),
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  popupIconCircle: {
    width: hp(10),
    height: hp(10),
    borderRadius: hp(5),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: hp(2),
  },
  popupTitle: {
    fontSize: ms(22),
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginBottom: vs(12),
  },
  popupMessage: {
    fontSize: ms(14),
    fontFamily: 'Inter_400Regular',
    color: '#D1D5DB',
    textAlign: 'center',
    lineHeight: ms(22),
    marginBottom: hp(3),
    paddingHorizontal: wp(2),
  },
  popupReasonBox: {
    width: '100%',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
    borderRadius: ms(14),
    padding: wp(3.5),
    marginBottom: hp(2.5),
  },
  popupReasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(6),
    marginBottom: vs(4),
  },
  popupReasonLabel: {
    fontSize: ms(10.5),
    fontFamily: 'Inter_700Bold',
    color: '#FCA5A5',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  popupReasonText: {
    fontSize: ms(13),
    fontFamily: 'Inter_500Medium',
    color: '#FECACA',
    lineHeight: ms(19),
  },
  popupButton: {
    width: '100%',
    height: vs(52),
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupButtonText: {
    fontSize: ms(16),
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: '#fff',
  },
  popoverBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  submittedPopoverOuter: {
    position: 'absolute',
    width: wp(66),
    maxWidth: wp(84),
  },
  submittedPopover: {
    borderRadius: ms(16),
    padding: wp(3.5),
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.34)',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 16,
  },
  popoverCaret: {
    position: 'absolute',
    top: -s(5.5),
    right: wp(19),
    width: s(11),
    height: s(11),
    backgroundColor: '#260909',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.34)',
    transform: [{ rotate: '45deg' }],
    zIndex: 3,
    elevation: 16,
  },
  popoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: vs(8),
  },
  popoverTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(6),
  },
  popoverDot: {
    width: ms(6.5),
    height: ms(6.5),
    borderRadius: ms(3.25),
    backgroundColor: '#EF4444',
  },
  popoverHeading: {
    fontSize: ms(10),
    fontFamily: 'Inter_700Bold',
    color: '#FCA5A5',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  popoverClosePill: {
    width: wp(5.5),
    height: wp(5.5),
    borderRadius: wp(2.75),
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverDivider: {
    height: 1,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    marginBottom: vs(8),
  },
  popoverBodyCard: {
    backgroundColor: 'rgba(20, 20, 20, 0.9)',
    borderRadius: ms(12),
    borderWidth: 1,
    borderColor: '#1F1F1F',
    paddingHorizontal: wp(3),
    paddingVertical: vs(8),
  },
  popoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2.5),
  },
  popoverIconWrap: {
    width: wp(7.5),
    height: wp(7.5),
    borderRadius: wp(3.75),
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverTextCol: {
    flex: 1,
  },
  popoverFieldLabel: {
    fontSize: ms(9),
    fontFamily: 'Inter_500Medium',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  popoverValue: {
    fontSize: ms(12.5),
    fontFamily: 'Inter_600SemiBold',
    color: '#FFFFFF',
    marginTop: 1,
  },
  popoverRowDivider: {
    height: 1,
    backgroundColor: '#1F1F1F',
    marginVertical: vs(7),
  },
});
