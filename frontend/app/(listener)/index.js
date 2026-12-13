import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Switch,
  ScrollView,
  Animated,
  Modal,
  Pressable,
  Alert,
  ActivityIndicator,
  RefreshControl,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ms, s, vs, hp, wp, SCREEN_HEIGHT, SCREEN_WIDTH } from '../../utils/responsive';
import { getAvatarUrl } from '../../utils/avatars';
import { listenerAPI, userAPI, walletAPI, authAPI, listenersAPI } from '../../utils/api';
import { Platform } from 'react-native';
import { useFocusEffect, useRouter, useNavigation } from 'expo-router';
import { useStatusSSE } from '../../utils/useStatusSSE';
import StatusPopup from '../../components/shared/StatusPopup';
import { incomingCallNative } from '../../utils/incomingCall';
import { BRAND } from '../../utils/brand';


const ConfirmationModal = ({ visible, isOnline, onConfirm, onCancel }) => {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) {
      setLoading(false);
    }
  }, [visible]);

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
    >
      <Pressable style={styles.modalOverlay} onPress={loading ? null : onCancel}>
        <View style={styles.modalContent}>
          {}
          <TouchableOpacity 
            style={styles.closeBtn} 
            activeOpacity={0.7} 
            onPress={onCancel}
            disabled={loading}
          >
            <Ionicons name="close" size={24} color="rgba(255,255,255,0.6)" />
          </TouchableOpacity>

          <View style={[styles.modalIconContainer, isOnline ? styles.modalIconOffline : styles.modalIconOnline]}>
            <Ionicons 
              name={isOnline ? "power" : "radio"} 
              size={32} 
              color="#fff" 
            />
          </View>
          
          <Text style={styles.modalTitle}>
            {isOnline ? 'Go Offline?' : 'Go Online?'}
          </Text>
          <Text style={styles.modalSub}>
            {isOnline 
              ? 'You will stop receiving new calls and earning until you switch back online.' 
              : 'You will start receiving calls from users and can start earning!'}
          </Text>

          <View style={styles.modalButtons}>
            <TouchableOpacity 
              style={styles.modalCancelBtn} 
              onPress={onCancel}
              activeOpacity={0.7}
              disabled={loading}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.modalConfirmBtn, isOnline ? styles.modalConfirmOffline : styles.modalConfirmOnline]} 
              onPress={handleConfirm}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.modalConfirmText}>
                  {isOnline ? 'Confirm Offline' : 'Confirm Online'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
};

const CantGoOnlinePopup = ({ visible, onClose }) => {
  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
    >
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <View style={styles.modalContent}>
          {}
          <TouchableOpacity 
            style={styles.closeBtn} 
            activeOpacity={0.7} 
            onPress={onClose}
          >
            <Ionicons name="close" size={24} color="rgba(255,255,255,0.6)" />
          </TouchableOpacity>

          <View style={[styles.modalIconContainer, { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
            <Ionicons name="alert" size={32} color="#EF4444" />
          </View>
          
          <Text style={styles.modalTitle}>Cannot Go Online</Text>
          <Text style={styles.modalSub}>
            Please enable audio, video calls or chat to go online and receive requests.
          </Text>

          <TouchableOpacity 
            style={{
              width: '100%',
              backgroundColor: '#EF4444',
              paddingVertical: 16,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 18,
            }}
            onPress={onClose}
            activeOpacity={0.8}
          >
            <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: 'bold' }}>Got it</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
};

export default function ListenerHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();

  useEffect(() => {
    const parentNav = navigation.getParent() || navigation;
    parentNav.setOptions({
      gestureEnabled: false,
    });

    const backAction = () => {
      const state = parentNav.getState();
      const routes = state?.routes || [];
      if (routes.length >= 2) {
        const prevRoute = routes[routes.length - 2];
        const prevName = prevRoute?.name?.toLowerCase() || '';
        if (
          prevName.includes('auth') ||
          prevName.includes('login') ||
          prevName.includes('signup') ||
          prevName.includes('welcome') ||
          prevName === 'index'
        ) {
          return true;
        }
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    const unsubscribe = parentNav.addListener('beforeRemove', (e) => {
      const actionType = e.data?.action?.type;
      if (actionType === 'GO_BACK' || actionType === 'POP') {
        const state = parentNav.getState();
        const routes = state?.routes || [];
        if (routes.length >= 2) {
          const currentRoute = routes[routes.length - 1];
          const prevRoute = routes[routes.length - 2];
          const currentName = currentRoute?.name?.toLowerCase() || '';
          const prevName = prevRoute?.name?.toLowerCase() || '';

          // If we are popping back from a sub-screen to listener home/index, allow it
          if (
            prevName.includes('index') ||
            prevName.includes('tabs') ||
            prevName.includes('listener')
          ) {
            return;
          }

          if (
            prevName.includes('auth') ||
            prevName.includes('login') ||
            prevName.includes('signup') ||
            prevName.includes('welcome')
          ) {
            e.preventDefault();
          }
        }
      }
    });

    return () => {
      backHandler.remove();
      unsubscribe();
    };
  }, [navigation]);

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [isOnline, setIsOnline] = useState(false);
  const [userAvatar, setUserAvatar] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showCantGoOnline, setShowCantGoOnline] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusErrorVisible, setStatusErrorVisible] = useState(false);
  const [statusErrorTitle, setStatusErrorTitle] = useState('');
  const [statusErrorMessage, setStatusErrorMessage] = useState('');

  useStatusSSE(
    useCallback((data) => {
      AsyncStorage.getItem('user').then((userStr) => {
        if (userStr) {
          const userObj = JSON.parse(userStr);
          const currentUserId = userObj.id || userObj._id;
          if (currentUserId && data.userId === currentUserId.toString()) {
            console.log('[Listener Home] SSE status synced:', data.isOnline);
            setIsOnline(data.isOnline);
          }
        }
      });
    }, [])
  );

  const [syncingLedger, setSyncingLedger] = useState(false);

  const handleSyncLedger = useCallback(async () => {
    setSyncingLedger(true);
    try {
      const statsRes = await listenerAPI.getEarningsStats({ sync: true });
      if (statsRes?.data) {
        setEarningsStats(statsRes.data);
        if (statsRes.data.totalEarnings !== undefined) {
          setEarnings(statsRes.data.totalEarnings);
        }
      }
    } catch (err) {
      console.log('Error syncing ledger:', err);
    } finally {
      setSyncingLedger(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      try {
        const meRes = await authAPI.me();
        if (meRes?.data) {
          const u = meRes.data;
          await AsyncStorage.setItem('user', JSON.stringify(u));
          if (u.gender) await AsyncStorage.setItem('userGender', u.gender);
          if (u.avatarIndex !== undefined) await AsyncStorage.setItem('userAvatarIndex', u.avatarIndex.toString());
          if (u.name) await AsyncStorage.setItem('userName', u.name);
        }
      } catch (meErr) {
        console.log('Error refreshing auth inside listener onRefresh:', meErr);
      }

      const userStr = await AsyncStorage.getItem('user');
      let role = 'LISTENER';
      if (userStr) {
        try {
          const userObj = JSON.parse(userStr);
          role = userObj.role || 'LISTENER';
        } catch (e) {}
      }

      if (role === 'LISTENER') {
        const profileRes = await listenerAPI.getMyProfile();
        if (profileRes?.data) {
          setEarnings(profileRes.data.earnings || 0);
          setTotalCalls({ audio: profileRes.data.audioCalls || 0, video: profileRes.data.videoCalls || 0 });
          setTotalChats(profileRes.data.totalChats || 0);
          setIsOnline(profileRes.data.isOnline);
          setAudioEnabled(profileRes.data.audioEnabled !== false);
          setVideoEnabled(profileRes.data.videoEnabled === true);
          setChatEnabled(profileRes.data.chatEnabled !== false);
        }

        // Ledger-reconciled earnings (always matches the transaction history)
        try {
          const statsRes = await listenerAPI.getEarningsStats({ sync: true });
          if (statsRes?.data) setEarningsStats(statsRes.data);
        } catch (statsErr) {
          console.log('Error fetching earnings stats:', statsErr);
        }

        const balRes = await walletAPI.getBalance();
        if (balRes?.data) setBalance(balRes.data.coins);
      }
    } catch (e) {
      console.error('Error refreshing listener data:', e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(0.3)).current;

  // Pulse shimmer animation loop
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, { toValue: 0.7, duration: 800, useNativeDriver: true }),
        Animated.timing(shimmerAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    if (isOnline) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isOnline]);

  const [earnings, setEarnings] = useState(0);
  const [totalCalls, setTotalCalls] = useState({ audio: 0, video: 0 });
  const [totalChats, setTotalChats] = useState(0);
  const [balance, setBalance] = useState(0);
  // Ledger-backed earnings stats (reconciled against transaction history)
  const [earningsStats, setEarningsStats] = useState(null);

  useFocusEffect(
    useCallback(() => {
      const loadListenerData = async () => {
        setIsLoading(true);
        try {
          // Refresh Avatar/Profile first from authAPI.me()
          try {
            const meRes = await authAPI.me();
            if (meRes?.data) {
              const u = meRes.data;
              await AsyncStorage.setItem('user', JSON.stringify(u));
              if (u.gender) await AsyncStorage.setItem('userGender', u.gender);
              if (u.avatarIndex !== undefined) await AsyncStorage.setItem('userAvatarIndex', u.avatarIndex.toString());
              if (u.name) await AsyncStorage.setItem('userName', u.name);
            }
          } catch (meErr) {
            console.log('Error refreshing auth inside listener index:', meErr);
          }

          const gender = await AsyncStorage.getItem('userGender');
          const avatarIndex = await AsyncStorage.getItem('userAvatarIndex');
          if (gender && avatarIndex) {
            setUserAvatar(getAvatarUrl(gender, avatarIndex));
          }

          const userStr = await AsyncStorage.getItem('user');
          let userId = null;
          let role = 'LISTENER';
          if (userStr) {
            const userObj = JSON.parse(userStr);
            userId = userObj.id || userObj._id;
            role = userObj.role || 'LISTENER';
          }

          if (userId && role === 'LISTENER') {
            const profileRes = await listenerAPI.getMyProfile();
            if (profileRes?.data) {
              setEarnings(profileRes.data.earnings || 0);
              const sessions = profileRes.data.totalSessions || 0;
              setTotalCalls({ audio: profileRes.data.audioCalls || 0, video: profileRes.data.videoCalls || 0 });
              setTotalChats(profileRes.data.totalChats || 0);
              setIsOnline(profileRes.data.isOnline);
              setAudioEnabled(profileRes.data.audioEnabled !== false);
              setVideoEnabled(profileRes.data.videoEnabled === true);
              setChatEnabled(profileRes.data.chatEnabled !== false);
            }

            // Ledger-reconciled earnings (always matches the transaction history)
            try {
              const statsRes = await listenerAPI.getEarningsStats();
              if (statsRes?.data) setEarningsStats(statsRes.data);
            } catch (statsErr) {
              console.log('Error fetching earnings stats:', statsErr);
            }

            const balRes = await walletAPI.getBalance();
            if (balRes?.data) setBalance(balRes.data.coins);

            // Check & request 'Display over other apps' overlay permission for listeners on Android
            if (Platform.OS === 'android') {
              const hasOverlay = await incomingCallNative.hasOverlayPermission();
              if (!hasOverlay) {
                Alert.alert(
                  'Display Over Other Apps Required',
                  `To display full-screen incoming call pages while using other apps, ${BRAND.name} requires the "Display over other apps" permission.`,
                  // TukTuk: 'To display full-screen incoming call pages while using other apps, TukTuk requires the "Display over other apps" permission.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Enable in Settings',
                      onPress: () => incomingCallNative.requestOverlayPermission(),
                    },
                  ]
                );
              }
            }
          }

        } catch (e) {
          console.error('Error fetching listener data:', e);
        } finally {
          setIsLoading(false);
        }
      };
      loadListenerData();
    }, [])
  );

  const handleStatusToggle = () => {
    if (!isOnline && !audioEnabled && !videoEnabled && !chatEnabled) {
      setShowCantGoOnline(true);
      return;
    }
    setShowConfirm(true);
  };

  const confirmStatusChange = async () => {
    try {
      if (isOnline) {
        await listenerAPI.goOffline();
        setIsOnline(false);
      } else {
        await listenerAPI.goOnline();
        setIsOnline(true);
      }
    } catch (e) {
      console.error('Failed to change status', e);
      setStatusErrorTitle('Status Update Failed');
      setStatusErrorMessage('Failed to update your status. Please check your connection and try again.');
      setStatusErrorVisible(true);
    }
    setShowConfirm(false);
  };

  const updateSettings = async (updates) => {
    try {
      await listenerAPI.updateSettings(updates);
    } catch (e) {
      console.error('Failed to update settings', e);
      setStatusErrorTitle('Settings Update Failed');
      setStatusErrorMessage('Failed to save your settings. Please check your connection and try again.');
      setStatusErrorVisible(true);
      onRefresh();
    }
  };


  if (isLoading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="light" />
        
        {/* Header Skeleton */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Animated.View style={[styles.skeletonLogo, { opacity: shimmerAnim }]} />
          </View>
          <View style={styles.headerRight}>
            <Animated.View style={[styles.skeletonAvatar, { opacity: shimmerAnim }]} />
          </View>
        </View>

        {/* Status Banner Skeleton */}
        <Animated.View style={[styles.skeletonBanner, { opacity: shimmerAnim }]} />

        <View style={styles.scrollContent}>
          {/* TalkMingo Mode Card Skeleton (TukTuk: TukTuk Mode Card Skeleton) */}
          <View style={styles.skeletonCard}>
            <Animated.View style={[styles.skeletonTitle, { opacity: shimmerAnim }]} />
            <View style={styles.skeletonToggleRow}>
              <Animated.View style={[styles.skeletonToggleLeft, { opacity: shimmerAnim }]} />
              <Animated.View style={[styles.skeletonToggleRight, { opacity: shimmerAnim }]} />
            </View>
            <View style={styles.cardDivider} />
            <View style={styles.skeletonToggleRow}>
              <Animated.View style={[styles.skeletonToggleLeft, { opacity: shimmerAnim }]} />
              <Animated.View style={[styles.skeletonToggleRight, { opacity: shimmerAnim }]} />
            </View>
            <View style={styles.cardDivider} />
            <View style={styles.skeletonToggleRow}>
              <Animated.View style={[styles.skeletonToggleLeft, { opacity: shimmerAnim }]} />
              <Animated.View style={[styles.skeletonToggleRight, { opacity: shimmerAnim }]} />
            </View>
          </View>

          {/* Go Online Card Skeleton */}
          <Animated.View style={[styles.skeletonOnlineCard, { opacity: shimmerAnim }]} />

          {/* Today's Earnings Card Skeleton */}
          <View style={styles.skeletonCard}>
            <Animated.View style={[styles.skeletonTitle, { opacity: shimmerAnim }]} />
            <View style={{ gap: 12 }}>
              <Animated.View style={[styles.skeletonEarningRow, { opacity: shimmerAnim }]} />
              <View style={styles.cardDivider} />
              <Animated.View style={[styles.skeletonEarningRow, { width: '80%', opacity: shimmerAnim }]} />
              <View style={styles.cardDivider} />
              <Animated.View style={[styles.skeletonEarningRow, { width: '60%', opacity: shimmerAnim }]} />
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="light" />

      <ConfirmationModal 
        visible={showConfirm}
        isOnline={isOnline}
        onConfirm={confirmStatusChange}
        onCancel={() => setShowConfirm(false)}
      />

      <CantGoOnlinePopup 
        visible={showCantGoOnline}
        onClose={() => setShowCantGoOnline(false)}
      />

      <StatusPopup
        visible={statusErrorVisible}
        type="error"
        title={statusErrorTitle}
        message={statusErrorMessage}
        onClose={() => setStatusErrorVisible(false)}
      />

      {}
      <LinearGradient
        colors={['transparent', '#1A0000', '#4A0000']}
        locations={[0, 0.65, 1]}
        style={styles.bgGradient}
      />

      {}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image 
            source={BRAND.splashLogo} 
            // TukTuk: source={require('../../images/tuktuk_horizontal.png')}
            style={styles.logoImage} 
            resizeMode="contain" 
          />
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity 
            activeOpacity={0.7} 
            onPress={() => router.push('/(listener)/listener-profile')}
          >
            <Image
              source={userAvatar ? { uri: userAvatar } : require('../../images/user_avatar.png')}
              style={styles.headerAvatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      {}
      <LinearGradient
        colors={isOnline 
          ? ['rgba(16, 185, 129, 0.15)', 'rgba(16, 185, 129, 0.05)'] 
          : ['rgba(107, 114, 128, 0.15)', 'rgba(107, 114, 128, 0.05)']}
        style={[styles.statusBanner, isOnline ? styles.statusBannerOnline : styles.statusBannerOffline]}
      >
        <View style={styles.statusBannerContent}>
          <Animated.View style={[styles.bannerDot, isOnline && styles.bannerDotOnline, isOnline && { transform: [{ scale: pulseAnim }] }]} />
          <Text style={[styles.statusBannerText, isOnline ? styles.statusBannerTextOnline : styles.statusBannerTextOffline]}>
            You are {isOnline ? 'ONLINE' : 'OFFLINE'}
          </Text>
        </View>
        <Text style={styles.statusBannerSub}>
          {isOnline ? 'You will receive calls/chats from users' : 'Switch online to start earning'}
        </Text>
      </LinearGradient>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#A855F7']}
            tintColor="#A855F7"
          />
        }
      >
        {}
        <View style={[styles.card, isOnline && { opacity: 0.7 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: vs(10) }}>
            <Text style={[styles.cardTitle, { marginBottom: 0 }]}>{BRAND.modeTitle}</Text>
            {/* TukTuk: <Text style={[styles.cardTitle, { marginBottom: 0 }]}>TukTuk Mode</Text> */}
            {isOnline && (
              <View style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                <Text style={{ color: '#EF4444', fontSize: 10, fontWeight: 'bold' }}>OFFLINE TO EDIT</Text>
              </View>
            )}
          </View>

          {}
          <View style={styles.toggleRow}>
            <View style={styles.toggleLeft}>
              <Ionicons name="mic-outline" size={20} color="#9CA3AF" />
              <Text style={styles.toggleLabel}>Audio</Text>
            </View>
            <Switch
              value={audioEnabled}
              disabled={isOnline}
              onValueChange={(val) => {
                setAudioEnabled(val);
                updateSettings({ audioEnabled: val });
                if (!val && !videoEnabled && !chatEnabled && isOnline) {
                  setIsOnline(false);
                  listenerAPI.goOffline();
                }
              }}
              trackColor={{ false: '#333', true: '#22C55E' }}
              thumbColor="#fff"
              ios_backgroundColor="#333"
            />
          </View>

          {}
          <View style={styles.cardDivider} />

          {}
          <View style={styles.toggleRow}>
            <View style={styles.toggleLeft}>
              <Ionicons name="videocam-outline" size={20} color="#9CA3AF" />
              <Text style={styles.toggleLabel}>Video</Text>
            </View>
            <Switch
              value={videoEnabled}
              disabled={isOnline}
              onValueChange={(val) => {
                setVideoEnabled(val);
                updateSettings({ videoEnabled: val });
                if (!val && !audioEnabled && !chatEnabled && isOnline) {
                  setIsOnline(false);
                  listenerAPI.goOffline();
                }
              }}
              trackColor={{ false: '#333', true: '#22C55E' }}
              thumbColor="#fff"
              ios_backgroundColor="#333"
            />
          </View>

          {}
          <View style={styles.cardDivider} />

          {}
          <View style={styles.toggleRow}>
            <View style={styles.toggleLeft}>
              <Ionicons name="chatbubble-outline" size={20} color="#9CA3AF" />
              <Text style={styles.toggleLabel}>Chat</Text>
            </View>
            <Switch
              value={chatEnabled}
              disabled={isOnline}
              onValueChange={(val) => {
                setChatEnabled(val);
                updateSettings({ chatEnabled: val });
                if (!val && !audioEnabled && !videoEnabled && isOnline) {
                  setIsOnline(false);
                  listenerAPI.goOffline();
                }
              }}
              trackColor={{ false: '#333', true: '#22C55E' }}
              thumbColor="#fff"
              ios_backgroundColor="#333"
            />
          </View>
          
          {isOnline && (
            <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 12, textAlign: 'center', fontStyle: 'italic' }}>
              You must go offline to change these settings
            </Text>
          )}
        </View>

        {}
        <TouchableOpacity
          style={[styles.onlineCard, isOnline ? styles.onlineCardActive : styles.onlineCardInactive]}
          activeOpacity={0.8}
          onPress={handleStatusToggle}
        >
          <View style={styles.onlineCardInner}>
            <View style={[styles.onlineIconContainer, isOnline ? styles.onlineIconActive : styles.onlineIconInactive]}>
              <Ionicons 
                name={isOnline ? "power" : "power-outline"} 
                size={32} 
                color={isOnline ? "#fff" : "#9CA3AF"} 
              />
            </View>
            <View style={styles.onlineTextContainer}>
              <Text style={styles.onlineMainText}>
                {isOnline ? 'Go Offline' : 'Go Online'}
              </Text>
              <Text style={styles.onlineSubText}>
                {isOnline ? 'Stop receiving calls' : 'Tap to become available'}
              </Text>
            </View>
            <View style={styles.toggleIndicator}>
              <View style={[styles.toggleBall, isOnline && styles.toggleBallActive]} />
            </View>
          </View>
        </TouchableOpacity>

        {}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Total Earnings</Text>
            {earningsStats && (
              <TouchableOpacity
                activeOpacity={earningsStats.synced ? 1 : 0.7}
                disabled={earningsStats.synced || refreshing || syncingLedger}
                onPress={handleSyncLedger}
                style={[styles.syncBadge, earningsStats.synced ? styles.syncBadgeOk : styles.syncBadgeWarn]}
              >
                <Ionicons
                  name={earningsStats.synced ? 'checkmark-circle' : 'warning'}
                  size={13}
                  color={earningsStats.synced ? '#22C55E' : '#F59E0B'}
                />
                <Text style={[styles.syncBadgeText, { color: earningsStats.synced ? '#22C55E' : '#F59E0B' }]}>
                  {earningsStats.synced ? 'Ledger synced' : 'Mismatch — click to sync'}
                </Text>
                {!earningsStats.synced && (
                  syncingLedger ? (
                    <ActivityIndicator size="small" color="#F59E0B" style={{ marginLeft: 2 }} />
                  ) : (
                    <Ionicons
                      name="refresh"
                      size={13}
                      color="#F59E0B"
                      style={{ marginLeft: 2 }}
                    />
                  )
                )}
              </TouchableOpacity>
            )}
          </View>

          {}
          <View style={[styles.earningsRow, { marginTop: vs(8) }]}>
            <Text style={styles.earningsLabel}>Estimated Earnings</Text>
            <Text style={styles.earningsValue}>₹{earningsStats ? earningsStats.totalEarnings : earnings}</Text>
          </View>

          {}
          <View style={styles.cardDivider} />

          {}
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}><Ionicons name="mic" size={12} color="#22C55E" />  Audio</Text>
            <Text style={styles.breakdownValue}>₹{earningsStats ? earningsStats.breakdown.audio : 0}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}><Ionicons name="videocam" size={12} color="#3B82F6" />  Video</Text>
            <Text style={styles.breakdownValue}>₹{earningsStats ? earningsStats.breakdown.video : 0}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}><Ionicons name="chatbubble" size={12} color="#EC4899" />  Chat</Text>
            <Text style={styles.breakdownValue}>₹{earningsStats ? earningsStats.breakdown.chat : 0}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}><Ionicons name="gift" size={12} color="#EF4444" />  Gifts</Text>
            <Text style={styles.breakdownValue}>₹{earningsStats ? earningsStats.breakdown.gifts : 0}</Text>
          </View>

          {}
          <View style={styles.cardDivider} />

          {}
          <View style={styles.earningsRow}>
            <Text style={styles.earningsLabel}>Total Calls</Text>
            <Text style={styles.earningsCallsValue}>{String(earningsStats ? earningsStats.audioCalls : totalCalls.audio).padStart(2, '0')} Audio  •  {String(earningsStats ? earningsStats.videoCalls : totalCalls.video).padStart(2, '0')} Video</Text>
          </View>

          <View style={styles.cardDivider} />

          <View style={styles.earningsRow}>
            <Text style={styles.earningsLabel}>Total Chats</Text>
            <Text style={styles.earningsCallsValue}>{String(earningsStats ? earningsStats.totalChats : totalChats).padStart(2, '0')} Chats</Text>
          </View>

          {}
          <View style={styles.cardDivider} />
          <TouchableOpacity
            style={styles.payoutCta}
            activeOpacity={0.7}
            onPress={() => router.push('/(listener)/payout')}
          >
            <View style={styles.payoutCtaLeft}>
              <View style={styles.payoutCtaIcon}>
                <Ionicons name="wallet-outline" size={16} color="#C084FC" />
              </View>
              <View>
                <Text style={styles.payoutCtaTitle}>Request Payout</Text>
                <Text style={styles.payoutCtaSub}>Withdraw your earnings securely</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#6B7280" />
          </TouchableOpacity>
        </View>
      </ScrollView>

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
    height: SCREEN_HEIGHT * 0.4,
  },

  
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: s(16),
    paddingVertical: vs(10),
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  logoImage: {
    width: wp(34),
    height: hp(4),
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(10),
  },
  balanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 20,
    paddingHorizontal: s(10),
    paddingVertical: vs(5),
    gap: 4,
  },
  coinEmoji: {
    fontSize: ms(14, 0.3),
  },
  balanceText: {
    fontSize: ms(14, 0.3),
    color: '#fff',
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  headerAvatar: {
    width: s(36),
    height: s(36),
    borderRadius: s(18),
    borderWidth: 2,
    borderColor: '#EC4899',
  },

  
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: s(24),
  },
  modalContent: {
    backgroundColor: '#141414',
    borderRadius: 32,
    padding: s(24),
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#262626',
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: vs(16),
    right: s(24),
    width: s(32),
    height: s(32),
    borderRadius: s(16),
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  modalIconContainer: {
    width: s(80),
    height: s(80),
    borderRadius: s(40),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: vs(20),
  },
  modalIconOnline: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  modalIconOffline: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  modalTitle: {
    fontSize: ms(24, 0.3),
    fontWeight: '900',
    color: '#fff',
    fontFamily: 'Inter_900Black',
    marginBottom: vs(12),
  },
  modalSub: {
    fontSize: ms(14, 0.3),
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: vs(20),
    fontFamily: 'Inter_400Regular',
    marginBottom: vs(32),
  },
  modalButtons: {
    flexDirection: 'row',
    gap: s(12),
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: vs(16),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#1F1F1F',
  },
  modalCancelText: {
    fontSize: ms(16, 0.3),
    color: '#D1D5DB',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  modalConfirmBtn: {
    flex: 2,
    paddingVertical: vs(16),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  modalConfirmOnline: {
    backgroundColor: '#10B981',
  },
  modalConfirmOffline: {
    backgroundColor: '#EF4444',
  },
  modalConfirmText: {
    fontSize: ms(16, 0.3),
    color: '#fff',
    fontWeight: '800',
    fontFamily: 'Inter_800ExtraBold',
  },

  
  statusBanner: {
    marginHorizontal: s(16),
    marginTop: vs(8),
    marginBottom: vs(4),
    paddingVertical: vs(12),
    paddingHorizontal: s(16),
    borderRadius: 16,
    borderWidth: 1,
  },
  statusBannerOnline: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  statusBannerOffline: {
    backgroundColor: 'rgba(107, 114, 128, 0.1)',
    borderColor: 'rgba(107, 114, 128, 0.2)',
  },
  statusBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(8),
    marginBottom: vs(2),
  },
  bannerDot: {
    width: s(8),
    height: s(8),
    borderRadius: s(4),
    backgroundColor: '#6B7280',
  },
  bannerDotOnline: {
    backgroundColor: '#10B981',
  },
  statusBannerText: {
    fontSize: ms(15, 0.3),
    fontWeight: '800',
    fontFamily: 'Inter_900Black',
    letterSpacing: 0.5,
  },
  statusBannerTextOnline: {
    color: '#10B981',
  },
  statusBannerTextOffline: {
    color: '#9CA3AF',
  },
  statusBannerSub: {
    fontSize: ms(12, 0.3),
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
    marginLeft: s(16),
  },

  
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: s(16),
    paddingTop: vs(10),
    paddingBottom: vs(40),
    gap: vs(14),
  },

  
  card: {
    backgroundColor: '#141414',
    borderRadius: 18,
    paddingHorizontal: s(18),
    paddingVertical: vs(12),
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  cardTitle: {
    fontSize: ms(18, 0.3),
    fontWeight: '800',
    color: '#fff',
    fontFamily: 'Inter_900Black',
    marginBottom: vs(10),
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#1F1F1F',
    marginVertical: vs(8),
  },

  
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(10),
  },
  toggleLabel: {
    fontSize: ms(15, 0.3),
    color: '#E5E7EB',
    fontFamily: 'Inter_500Medium',
  },

  
  onlineCard: {
    borderRadius: 24,
    padding: s(2),
    borderWidth: 1,
  },
  onlineCardActive: {
    backgroundColor: '#10B981',
    borderColor: '#34D399',
  },
  onlineCardInactive: {
    backgroundColor: '#1F2937',
    borderColor: '#374151',
  },
  onlineCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: s(16),
    backgroundColor: '#111',
    borderRadius: 22,
  },
  onlineIconContainer: {
    width: s(56),
    height: s(56),
    borderRadius: s(28),
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineIconActive: {
    backgroundColor: '#064E3B',
  },
  onlineIconInactive: {
    backgroundColor: '#1F2937',
  },
  onlineTextContainer: {
    flex: 1,
    marginLeft: s(14),
  },
  onlineMainText: {
    fontSize: ms(18, 0.3),
    fontWeight: '800',
    color: '#fff',
    fontFamily: 'Inter_900Black',
  },
  onlineSubText: {
    fontSize: ms(12, 0.3),
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  toggleIndicator: {
    width: s(44),
    height: vs(24),
    borderRadius: 12,
    backgroundColor: '#1F2937',
    padding: 2,
    justifyContent: 'center',
  },
  toggleBall: {
    width: s(20),
    height: s(20),
    borderRadius: 10,
    backgroundColor: '#4B5563',
  },
  toggleBallActive: {
    backgroundColor: '#10B981',
    alignSelf: 'flex-end',
  },

  
  earningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  earningsLabel: {
    fontSize: ms(14, 0.3),
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
  },
  earningsValue: {
    fontSize: ms(18, 0.3),
    color: '#22C55E',
    fontWeight: '800',
    fontFamily: 'Inter_900Black',
  },
  earningsCallsValue: {
    fontSize: ms(14, 0.3),
    color: '#E5E7EB',
    fontFamily: 'Inter_500Medium',
  },

  // Ledger reconciliation UI
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: s(8),
    paddingVertical: vs(3),
    borderRadius: 10,
    borderWidth: 1,
  },
  syncBadgeOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  syncBadgeWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  syncBadgeText: {
    fontSize: ms(10, 0.3),
    fontFamily: 'Inter_700Bold',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: vs(4),
  },
  breakdownLabel: {
    fontSize: ms(13, 0.3),
    color: '#9CA3AF',
    fontFamily: 'Inter_500Medium',
  },
  breakdownValue: {
    fontSize: ms(13, 0.3),
    color: '#E5E7EB',
    fontFamily: 'Inter_700Bold',
  },

  // Payout CTA
  payoutCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: vs(6),
  },
  payoutCtaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(10),
  },
  payoutCtaIcon: {
    width: s(32),
    height: s(32),
    borderRadius: s(10),
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payoutCtaTitle: {
    fontSize: ms(13, 0.3),
    color: '#E5E7EB',
    fontFamily: 'Inter_700Bold',
  },
  payoutCtaSub: {
    fontSize: ms(10.5, 0.3),
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
    marginTop: 1,
  },

  // FAB & Random Styles
  floatingRandomWrapper: {
    position: 'absolute',
    zIndex: 100,
  },
  randomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EC4899',
    paddingVertical: vs(12),
    paddingHorizontal: s(20),
    borderRadius: 30,
    elevation: 8,
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  randomBtnText: {
    color: '#fff',
    fontSize: ms(16, 0.3),
    fontWeight: '800',
    fontFamily: 'Inter_900Black',
  },
  fabOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    paddingBottom: hp(15),
    paddingRight: wp(5),
  },
  fabMenu: {
    alignItems: 'center',
    gap: hp(2),
  },
  fabVideoRow: {
    alignSelf: 'flex-end',
  },
  fabBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(4),
  },
  fabCircle: {
    width: hp(7),
    height: hp(7),
    borderRadius: hp(3.5),
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabCloseCircle: {
    width: hp(7.5),
    height: hp(7.5),
    borderRadius: hp(3.75),
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  skeletonLogo: {
    width: wp(38),
    height: hp(5),
    marginLeft: -wp(6),
    backgroundColor: '#1F1F1F',
    borderRadius: 8,
  },
  skeletonAvatar: {
    width: s(36),
    height: s(36),
    borderRadius: s(18),
    backgroundColor: '#1F1F1F',
  },
  skeletonBanner: {
    marginHorizontal: s(16),
    marginTop: vs(8),
    marginBottom: vs(4),
    height: vs(60),
    borderRadius: 16,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  skeletonCard: {
    backgroundColor: '#141414',
    borderRadius: 18,
    paddingHorizontal: s(18),
    paddingVertical: vs(18),
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  skeletonTitle: {
    width: '40%',
    height: vs(20),
    backgroundColor: '#1F1F1F',
    borderRadius: 6,
    marginBottom: vs(16),
  },
  skeletonToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: vs(24),
  },
  skeletonToggleLeft: {
    width: '30%',
    height: vs(16),
    backgroundColor: '#1F1F1F',
    borderRadius: 4,
  },
  skeletonToggleRight: {
    width: s(40),
    height: vs(20),
    backgroundColor: '#1F1F1F',
    borderRadius: 10,
  },
  skeletonOnlineCard: {
    height: vs(80),
    borderRadius: 24,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#1F1F1F',
  },
  skeletonEarningRow: {
    width: '60%',
    height: vs(16),
    backgroundColor: '#1F1F1F',
    borderRadius: 4,
  },
});
