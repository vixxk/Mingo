import { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  FlatList,
  Animated,
  RefreshControl,
  BackHandler,
  AppState,
  Platform,
  DeviceEventEmitter,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useFocusEffect, useNavigation } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ms, s, vs, wp, hp, SCREEN_WIDTH } from '../../utils/responsive';
import { getAvatarUrl } from '../../utils/avatars';
import { walletAPI, listenersAPI, authAPI, callAPI, notificationAPI, adsAPI } from '../../utils/api';
import { socketService } from '../../utils/socket';
import { iapService } from '../../utils/iap';
import CoinsOfferPopup from '../../components/shared/CoinsOfferPopup';
import InsufficientBalancePopup from '../../components/shared/InsufficientBalancePopup';
import NotificationsPopup from '../../components/shared/NotificationsPopup';
import PaymentStateOverlay from '../../components/shared/PaymentStateOverlay';
import { useDirectPlayPurchase } from '../../utils/useDirectPlayPurchase';
import AdSlider from '../../components/shared/AdSlider';
import HomeSkeleton from '../../components/HomeSkeleton';
import { BRAND } from '../../utils/brand';



const CARD_WIDTH = wp(85);
const CARD_GAP = wp(4);


const LiveBadge = () => (
  <View style={styles.liveBadge}>
    <View style={styles.liveDot} />
    <Text style={styles.liveText}>Live</Text>
  </View>
);

const BusyBadge = ({ busySince }) => {
  const [elapsed, setElapsed] = useState('');

  useEffect(() => {
    if (!busySince) return;
    
    const updateElapsed = () => {
      const now = new Date();
      const busyTime = new Date(busySince);
      const diffMs = now - busyTime;
      const diffMins = Math.floor(diffMs / 60000);
      
      if (diffMins < 1) {
        setElapsed('1 min');
      } else {
        setElapsed(`${diffMins} min`);
      }
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 60000);
    return () => clearInterval(interval);
  }, [busySince]);

  return (
    <View style={[styles.liveBadge, { backgroundColor: 'rgba(239, 68, 68, 0.9)' }]}>
      <View style={[styles.liveDot, { backgroundColor: '#fff' }]} />
      <Text style={styles.liveText}>Busy{elapsed ? ` ${elapsed}` : ''}</Text>
    </View>
  );
};

const InactiveBadge = () => (
  <View style={[styles.liveBadge, { backgroundColor: 'rgba(107, 114, 128, 0.9)' }]}>
    <View style={[styles.liveDot, { backgroundColor: '#9CA3AF' }]} />
    <Text style={styles.liveText}>Offline</Text>
  </View>
);


const VerifiedBadge = () => (
  <View style={styles.verifiedBadge}>
    <View style={styles.verifiedBadgeBg} />
    <MaterialIcons name="verified" size={ms(16, 0.3)} color="#38BDF8" />
  </View>
);




const BestChoiceCard = ({ item, onCallPress, onChatPress, onProfilePress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();
  };

  const isInactive = !item.isLive || item.isBusy;
  const isAudioAvailable = !isInactive && item.audioEnabled !== false;
  const isVideoAvailable = !isInactive && item.videoEnabled === true;
  const isChatAvailable = !isInactive && item.chatEnabled !== false;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onProfilePress}
      style={styles.bestChoiceCardOuter}
    >
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <LinearGradient
          colors={item.gradientColors || ['#3B82F6', '#8B5CF6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.bestChoiceGradientBorder}
        >
          <View style={styles.bestChoiceCardInner}>
            <Image
              source={{ uri: item.image || getAvatarUrl(item.gender, item.avatarIndex) }}
              style={[styles.bestChoiceImage, isInactive && { opacity: 0.5 }]}
              resizeMode="cover"
            />
            {/* Live / Busy Badge */}
            <View style={styles.bestChoiceLiveBadgeWrapper}>
              {item.isBusy ? <BusyBadge busySince={item.busySince} /> : item.isLive ? <LiveBadge /> : <InactiveBadge />}
            </View>
            {/* Call / Chat actions stacked vertically on top right */}
            <View style={styles.bestChoiceActionStack}>
              <TouchableOpacity
                style={[styles.bestChoiceActionBtn, !isAudioAvailable && { opacity: 0.35, backgroundColor: 'rgba(0,0,0,0.3)' }]}
                activeOpacity={0.7}
                onPress={() => onCallPress('audio')}
                disabled={!isAudioAvailable}
              >
                <Ionicons name="call-outline" size={18} color={isAudioAvailable ? "#fff" : "rgba(255,255,255,0.4)"} />
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.bestChoiceActionBtn, !isVideoAvailable && { opacity: 0.35, backgroundColor: 'rgba(0,0,0,0.3)' }]}
                activeOpacity={0.7}
                onPress={() => onCallPress('video')}
                disabled={!isVideoAvailable}
              >
                <Ionicons name="videocam-outline" size={18} color={isVideoAvailable ? "#fff" : "rgba(255,255,255,0.4)"} />
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.bestChoiceActionBtn, !isChatAvailable && { opacity: 0.35, backgroundColor: 'rgba(0,0,0,0.3)' }]}
                activeOpacity={0.7}
                onPress={onChatPress}
                disabled={!isChatAvailable}
              >
                <Ionicons name="chatbubble-outline" size={18} color={isChatAvailable ? "#fff" : "rgba(255,255,255,0.4)"} />
              </TouchableOpacity>
            </View>
            {/* Listener Name + Verification */}
            <View style={styles.bestChoiceNameRow}>
              <Text style={styles.bestChoiceName} numberOfLines={1}>
                {item.name}
              </Text>
              {item.isVerified && <VerifiedBadge />}
            </View>
          </View>
        </LinearGradient>
      </Animated.View>
    </TouchableOpacity>
  );
};


const PeopleCard = ({ item, onCallPress, onChatPress, onProfilePress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();
  };

  const isInactive = !item.isLive || item.isBusy;
  const isAudioAvailable = !isInactive && item.audioEnabled !== false;
  const isVideoAvailable = !isInactive && item.videoEnabled === true;
  const isChatAvailable = !isInactive && item.chatEnabled !== false;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onProfilePress}
      style={styles.peopleCardWrapper}
    >
      <Animated.View style={[styles.peopleCard, { transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.peopleImageContainer}>
          <Image
            source={{ uri: item.image || getAvatarUrl(item.gender, item.avatarIndex) }}
            style={[styles.peopleImage, !item.isLive && { opacity: 0.5 }]}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['transparent', 'rgba(0, 0, 0, 0.8)']}
            style={styles.peopleNameGradient}
          />
          <View style={styles.peopleLiveBadgeWrapper}>
            {item.isBusy ? <BusyBadge busySince={item.busySince} /> : item.isLive ? <LiveBadge /> : <InactiveBadge />}
          </View>
          <View style={styles.peopleNameRow}>
            <Text style={styles.peopleName} numberOfLines={1}>
              {item.name}
            </Text>
            {item.isVerified && <VerifiedBadge />}
          </View>
        </View>
        <View style={styles.peopleActions}>
          <TouchableOpacity
            style={[styles.peopleActionBtn, !isAudioAvailable && { opacity: 0.35, backgroundColor: 'rgba(255,255,255,0.05)' }]}
            activeOpacity={0.7}
            onPress={() => onCallPress('audio')}
            disabled={!isAudioAvailable}
          >
            <Ionicons name="call-outline" size={18} color={isAudioAvailable ? "#22C55E" : "#6B7280"} />
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.peopleActionBtn, !isChatAvailable && { opacity: 0.35, backgroundColor: 'rgba(255,255,255,0.05)' }]}
            activeOpacity={0.7}
            onPress={onChatPress}
            disabled={!isChatAvailable}
          >
            <Ionicons name="chatbubble-outline" size={18} color={isChatAvailable ? "#fff" : "#6B7280"} />
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.peopleActionBtn, !isVideoAvailable && { opacity: 0.35, backgroundColor: 'rgba(255,255,255,0.05)' }]}
            activeOpacity={0.7}
            onPress={() => onCallPress('video')}
            disabled={!isVideoAvailable}
          >
            <Ionicons name="videocam-outline" size={18} color={isVideoAvailable ? "#3B82F6" : "#6B7280"} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

const PeopleListItem = ({ item, onCallPress, onChatPress, onProfilePress }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.98,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();
  };

  const isInactive = !item.isLive || item.isBusy;
  const isAudioAvailable = !isInactive && item.audioEnabled !== false;
  const isVideoAvailable = !isInactive && item.videoEnabled === true;
  const isChatAvailable = !isInactive && item.chatEnabled !== false;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onProfilePress}
      style={styles.peopleListItemWrapper}
    >
      <Animated.View style={[styles.peopleListItemCard, { transform: [{ scale: scaleAnim }] }]}>
        {/* Top Info Row: Avatar + Name + Status */}
        <View style={styles.peopleListTopRow}>
          <Image
            source={{ uri: item.image || getAvatarUrl(item.gender, item.avatarIndex) }}
            style={[styles.peopleListAvatar, !item.isLive && { opacity: 0.6 }]}
            resizeMode="cover"
          />
          <View style={styles.peopleListMeta}>
            <View style={styles.peopleListNameRow}>
              <Text style={styles.peopleListName} numberOfLines={1}>{item.name}</Text>
              {item.isVerified && <VerifiedBadge />}
            </View>
            <View style={styles.peopleListStatusRow}>
              <View
                style={[
                  styles.peopleListStatusDot,
                  {
                    backgroundColor: item.isBusy
                      ? '#EF4444'
                      : item.isLive
                      ? '#22C55E'
                      : '#9CA3AF',
                  },
                ]}
              />
              <Text style={styles.peopleListStatusText}>
                {item.isBusy ? 'Busy' : item.isLive ? 'Online' : 'Offline'}
              </Text>
            </View>
          </View>
        </View>

        {/* Action Buttons Row: Chat | Video | Audio */}
        <View style={styles.peopleListActionsRow}>
          {/* Chat Button */}
          <TouchableOpacity
            style={[
              styles.peopleListActionBtn,
              isChatAvailable
                ? styles.peopleListActionBtnActive
                : styles.peopleListActionBtnDisabled,
            ]}
            activeOpacity={0.7}
            disabled={!isChatAvailable}
            onPress={onChatPress}
          >
            <Ionicons
              name="chatbubble-ellipses"
              size={wp(4.2)}
              color={isChatAvailable ? '#fff' : '#6B7280'}
            />
            <Text
              style={[
                styles.peopleListActionText,
                isChatAvailable
                  ? styles.peopleListActionTextActive
                  : styles.peopleListActionTextDisabled,
              ]}
            >
              Chat
            </Text>
          </TouchableOpacity>

          {/* Video Button */}
          <TouchableOpacity
            style={[
              styles.peopleListActionBtn,
              isVideoAvailable
                ? styles.peopleListActionBtnActive
                : styles.peopleListActionBtnDisabled,
            ]}
            activeOpacity={0.7}
            disabled={!isVideoAvailable}
            onPress={() => onCallPress('video')}
          >
            <Ionicons
              name="videocam"
              size={wp(4.2)}
              color={isVideoAvailable ? '#fff' : '#6B7280'}
            />
            <Text
              style={[
                styles.peopleListActionText,
                isVideoAvailable
                  ? styles.peopleListActionTextActive
                  : styles.peopleListActionTextDisabled,
              ]}
            >
              Video
            </Text>
          </TouchableOpacity>

          {/* Audio Button */}
          <TouchableOpacity
            style={[
              styles.peopleListActionBtn,
              isAudioAvailable
                ? styles.peopleListActionBtnActive
                : styles.peopleListActionBtnDisabled,
            ]}
            activeOpacity={0.7}
            disabled={!isAudioAvailable}
            onPress={() => onCallPress('audio')}
          >
            <Ionicons
              name="call"
              size={wp(4.2)}
              color={isAudioAvailable ? '#fff' : '#6B7280'}
            />
            <Text
              style={[
                styles.peopleListActionText,
                isAudioAvailable
                  ? styles.peopleListActionTextActive
                  : styles.peopleListActionTextDisabled,
              ]}
            >
              Audio
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

export default function HomeScreen() {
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

          // If we are popping back from a sub-screen to index or tabs, allow it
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

  const [activeSlide, setActiveSlide] = useState(0);
  const flatListRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const [userAvatar, setUserAvatar] = useState(require('../../images/user_avatar.png'));
  const [coinBalance, setCoinBalance] = useState(0);
  const balanceRef = useRef(0); // latest known wallet balance — gates the offer popups
  const [diamondBalance, setDiamondBalance] = useState(0);
  const [discountTimeLeft, setDiscountTimeLeft] = useState(0);
  const [isFirstPurchaseEligible, setIsFirstPurchaseEligible] = useState(false);
  const [topOffer, setTopOffer] = useState(null);
  const [bestChoiceData, setBestChoiceData] = useState([]);
  const [peopleData, setPeopleData] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [ads, setAds] = useState([]);
  const [sliderInterval, setSliderInterval] = useState(4);
  const [showCoinsOffer, setShowCoinsOffer] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const {
    paymentOverlay,
    startDirectPurchase,
    retryPurchase,
    closeOverlay,
  } = useDirectPlayPurchase();

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('walletBalanceUpdated', (payload) => {
      if (typeof payload?.coins === 'number') {
        balanceRef.current = payload.coins;
        setCoinBalance(payload.coins);
      }
    });
    return () => sub.remove();
  }, []);
  const [signupTimestamp, setSignupTimestamp] = useState(Date.now());
  const promoConfigRef = useRef(null);
  const simTimerRef = useRef(null);
  const simSchedulingRef = useRef(false);
  const hasLoadedBalanceRef = useRef(false);
  const isScreenFocusedRef = useRef(false);
  const showCoinsOfferRef = useRef(false);
  const showInsufficientBalanceRef = useRef(false);

  useEffect(() => {
    showCoinsOfferRef.current = showCoinsOffer;
  }, [showCoinsOffer]);

  const loadRealData = useCallback(async () => {
    try {
      let gender = await AsyncStorage.getItem('userGender');
      let avatarIndex = await AsyncStorage.getItem('userAvatarIndex');
      
      if (!gender || avatarIndex === null || avatarIndex === undefined) {
        const userData = await AsyncStorage.getItem('user');
        if (userData) {
          const user = JSON.parse(userData);
          gender = gender || user.gender || 'Female';
          avatarIndex = avatarIndex !== null && avatarIndex !== undefined ? avatarIndex : (user.avatarIndex !== undefined ? user.avatarIndex.toString() : '0');
          
          await AsyncStorage.setItem('userGender', gender);
          await AsyncStorage.setItem('userAvatarIndex', avatarIndex);
        }
      }

      if (gender && avatarIndex !== null && avatarIndex !== undefined) {
        setUserAvatar(getAvatarUrl(gender, avatarIndex));
      }
    } catch (e) {
      console.error('Error loading avatar:', e);
    }

    let loadedPackages = [];
    let loadedPromo = promoConfigRef.current;
    try {
      const [balRes, pkgResult, promoResult] = await Promise.all([
        walletAPI.getBalance(),
        walletAPI.getPackages().catch((pkgErr) => {
          console.log('Error fetching packages for offer:', pkgErr);
          return null;
        }),
        walletAPI.getPromoConfig().catch((promoErr) => {
          console.log('Promo config fetch fallback:', promoErr?.message);
          return null;
        }),
      ]);

      if (Array.isArray(pkgResult?.data?.packages)) {
        loadedPackages = pkgResult.data.packages;
      }
      if (promoResult?.data) {
        promoConfigRef.current = promoResult.data;
        loadedPromo = promoResult.data;
      }

      const loCfg = loadedPromo?.limitedOfferPopup || {};
      const useCustomPricing = loCfg.pricingMode === 'custom';
      const targetPkg =
        loadedPackages.find((p) => String(p.id || p._id) === String(loCfg.packageId || '1')) ||
        loadedPackages.find((p) => Number(p.coins) === 80) ||
        loadedPackages[0];

      if (useCustomPricing || targetPkg) {
        const isStarterTarget =
          (targetPkg && (String(targetPkg.id || targetPkg._id) === '1' || (targetPkg.tag && targetPkg.tag.toLowerCase() === 'starter offer'))) ||
          String(loCfg.packageId || '1') === '1';
        const offerSku = isStarterTarget
          ? (targetPkg?.offerGoogleProductId || loCfg.starterOfferProductId || 'mingo_coins_80_offer')
          : (targetPkg?.googleProductId || (targetPkg?.coins ? `mingo_coins_${targetPkg.coins}` : 'mingo_coins_80_offer'));

        const resolvedCoins = useCustomPricing
          ? (Number(loCfg.customCoins) || 80)
          : (Number(targetPkg?.coins) || 80);
        const resolvedOrig = useCustomPricing
          ? (Number(loCfg.customOriginalPrice) || 62)
          : (Number(targetPkg?.originalPrice ?? targetPkg?.price) || 62);
        let resolvedNew = useCustomPricing
          ? (Number(loCfg.customNewPrice) || 31)
          : (offerSku === 'mingo_coins_80_offer'
              ? Math.round(resolvedOrig * 0.5)
              : (Number(targetPkg?.price) || 62));
        let resolvedDisplayPrice = '';
        let resolvedOfferToken = null;

        if (!useCustomPricing && Platform.OS === 'android' && iapService.isSupportedRuntime() && offerSku) {
          try {
            const playProducts = await iapService.fetchPlayProducts([offerSku]);
            const playItem = playProducts.get(offerSku);
            if (playItem) {
              if (typeof playItem.price === 'number') {
                resolvedNew = playItem.price;
              }
              if (playItem.displayPrice) {
                resolvedDisplayPrice = playItem.displayPrice;
              }
              if (playItem.offerToken) {
                resolvedOfferToken = playItem.offerToken;
              }
            }
          } catch (iapOfferErr) {
            console.log('Starter offer Play fetch fallback:', iapOfferErr?.message);
          }
        }

        const adminTitle = typeof loCfg.title === 'string' ? loCfg.title.trim() : '';
        const computedDiscount =
          targetPkg?.discount > 0
            ? targetPkg.discount
            : (resolvedOrig > resolvedNew ? Math.round(((resolvedOrig - resolvedNew) / resolvedOrig) * 100) : 0);

        setTopOffer({
          subtitle: (typeof loCfg.subtitle === 'string' && loCfg.subtitle.trim()) || 'Limited Time Offer',
          title: adminTitle || (computedDiscount > 0 ? `${computedDiscount}% Off` : (targetPkg?.tag || 'Starter Offer')),
          isCustomTitle: Boolean(adminTitle),
          coins: resolvedCoins,
          originalPrice: resolvedOrig,
          newPrice: resolvedNew,
          displayPrice: resolvedDisplayPrice,
          iconType: loCfg.iconType || 'gift_image',
          customImageUrl: loCfg.customImageUrl || '',
          ctaText: typeof loCfg.ctaText === 'string' ? loCfg.ctaText.trim() : '',
          packageId: targetPkg ? (targetPkg.id || targetPkg._id) : (loCfg.packageId || '1'),
          googleProductId: offerSku,
          offerToken: resolvedOfferToken,
        });
      }

      if (balRes?.data) {
        const liveCoins = balRes.data.coins || 0;
        balanceRef.current = liveCoins;
        hasLoadedBalanceRef.current = true;
        setCoinBalance(liveCoins);
        setDiamondBalance(balRes.data.diamonds || Math.floor(liveCoins / 10));
        if (balRes.data.signupTimestamp) {
          const actualSignupTime = new Date(balRes.data.signupTimestamp).getTime();
          const expiry = actualSignupTime + 6 * 3600 * 1000;
          setDiscountTimeLeft(Math.max(0, Math.floor((expiry - Date.now()) / 1000)));
          setSignupTimestamp(actualSignupTime);
        }
        setIsFirstPurchaseEligible(!!balRes.data.isFirstPurchaseEligible);
      }
    } catch (e) {
      console.log('Wallet fetch fallback:', e.message);
    }

    try {
      const listenersRes = await listenersAPI.getRecommended(50);
      if (listenersRes?.data) {
        const mappedListeners = listenersRes.data.map(l => ({
          id: l.id,
          name: l.name,
          isLive: l.isOnline,
          isBusy: l.isBusy,
          busySince: l.busySince,
          isVerified: l.isVerified,
          bestChoice: l.bestChoice,
          rating: l.rating || 0,
          audioEnabled: l.audioEnabled !== false, // default true
          videoEnabled: l.videoEnabled === true,  // default false
          chatEnabled: l.chatEnabled !== false,   // default true
          gradientColors: l.gradientColors || ['#3B82F6', '#8B5CF6'],
          gender: l.gender,
          avatarIndex: l.avatarIndex || 0,
        }));

        // Sort: Active (online) listeners first, then Inactive (offline),
        // preserving backend ordering so only 1 busy sample profile stays at top
        // and the other stays mixed randomly among online profiles.
        mappedListeners.sort((a, b) => {
          if (a.isLive && !b.isLive) return -1;
          if (!a.isLive && b.isLive) return 1;
          return 0;
        });

        // TalkMingo Mates / Best Choice logic (TukTuk: TukTuk Mates / Best Choice logic):
        // Priority given to online listeners. If total online listeners < 5, fill remainder with offline listeners (disabled card UI).
        const onlineBestChoice = mappedListeners.filter(l => l.bestChoice && l.isLive);
        const otherOnline = mappedListeners
          .filter(l => l.isLive && !l.bestChoice)
          .sort((a, b) => (b.rating || 0) - (a.rating || 0));

        const combinedOnline = [...onlineBestChoice, ...otherOnline];

        let finalBestChoiceData = [];

        if (combinedOnline.length >= 5) {
          if (onlineBestChoice.length >= 5) {
            finalBestChoiceData = onlineBestChoice;
          } else {
            finalBestChoiceData = combinedOnline.slice(0, 5);
          }
        } else {
          // If total online listeners < 5, show ALL online listeners followed by offline listeners up to 5
          const neededOfflineCount = 5 - combinedOnline.length;
          const offlineBestChoice = mappedListeners.filter(l => l.bestChoice && !l.isLive);
          const otherOffline = mappedListeners
            .filter(l => !l.bestChoice && !l.isLive)
            .sort((a, b) => (b.rating || 0) - (a.rating || 0));

          const combinedOffline = [...offlineBestChoice, ...otherOffline];
          const fillOffline = combinedOffline.slice(0, neededOfflineCount);

          finalBestChoiceData = [...combinedOnline, ...fillOffline];
        }

        setBestChoiceData(finalBestChoiceData);
        setPeopleData(mappedListeners);
      } else {
        setBestChoiceData([]);
        setPeopleData([]);
      }
    } catch (e) {
      console.log('Listeners fetch fallback:', e.message);
    } finally {
      setLoading(false);
    }

    try {
      const adsRes = await adsAPI.getActiveAds();
      if (adsRes?.data) {
        // Backend may still return a bare array while the new shape is rolling out
        const adsData = Array.isArray(adsRes.data) ? adsRes.data : (adsRes.data.ads || []);
        setAds(adsData);
        if (adsRes.data.sliderInterval) setSliderInterval(adsRes.data.sliderInterval);
      }
    } catch (e) {
      console.log('Ads fetch fallback:', e.message);
    }
  }, []);

  // Cards do not auto-update in real-time; users pull to refresh or re-focus to load new data

  const maybeTriggerEmptyWalletSim = useCallback(async () => {
    if (simSchedulingRef.current) return;
    simSchedulingRef.current = true;
    try {
      // Only trigger after a fresh login / signup, and never when another popup is in the way
      const pendingSimOnLogin = await AsyncStorage.getItem('pendingEmptyWalletSimOnLogin');
      if (pendingSimOnLogin !== 'true') return;

      if (!promoConfigRef.current) {
        try {
          const promoRes = await walletAPI.getPromoConfig();
          if (promoRes?.data) {
            promoConfigRef.current = promoRes.data;
          }
        } catch (promoErr) {}
      }

      const sim = promoConfigRef.current?.emptyWalletSimulation;
      if (!sim || sim.enabled === false) return;

      if (!hasLoadedBalanceRef.current) {
        try {
          const balRes = await walletAPI.getBalance();
          if (balRes?.data?.coins !== undefined) {
            balanceRef.current = balRes.data.coins || 0;
            hasLoadedBalanceRef.current = true;
          }
        } catch (balErr) {}
      }

      if (balanceRef.current !== 0) {
        if (hasLoadedBalanceRef.current) {
          await AsyncStorage.removeItem('pendingEmptyWalletSimOnLogin');
        }
        return;
      }

      const pendingWelcome = await AsyncStorage.getItem('pendingWelcomePopup');
      if (pendingWelcome === 'true') return;
      const pendingLoginOffers = await AsyncStorage.getItem('showLoginOffers');
      const pendingCoinsWelcome = await AsyncStorage.getItem('welcomeCoinsOfferPending');
      if (pendingLoginOffers === 'true' || pendingCoinsWelcome === 'true') return;
      if (showCoinsOfferRef.current || showInsufficientBalanceRef.current) return;

      const userStr = await AsyncStorage.getItem('user');
      if (!userStr) return;
      const user = JSON.parse(userStr);
      if (String(user.role || 'USER').toUpperCase() !== 'USER') return;
      const uid = user._id || user.id || 'default';

      if (sim.firstLoginOnly === true) {
        const alreadyTriggered = await AsyncStorage.getItem(`hasTriggeredFirstLoginSim_${uid}`);
        if (alreadyTriggered === 'true') {
          await AsyncStorage.removeItem('pendingEmptyWalletSimOnLogin');
          return;
        }
      } else {
        const cooldownMs = Math.max(0, Number(sim.cooldownMinutes) || 0) * 60 * 1000;
        if (cooldownMs > 0) {
          const lastAtStr = await AsyncStorage.getItem(`lastEmptyWalletSimAt_${uid}`);
          const lastAt = lastAtStr ? parseInt(lastAtStr, 10) : 0;
          if (lastAt && Date.now() - lastAt < cooldownMs) {
            await AsyncStorage.removeItem('pendingEmptyWalletSimOnLogin');
            return;
          }
        }
      }

      if (simTimerRef.current) {
        clearTimeout(simTimerRef.current);
        simTimerRef.current = null;
      }

      const delayMs = Math.min(60, Math.max(1, Number(sim.delaySeconds) || 4)) * 1000;
      simTimerRef.current = setTimeout(async () => {
        simTimerRef.current = null;
        try {
          if (!isScreenFocusedRef.current || AppState.currentState === 'background') return;
          if (balanceRef.current !== 0) return;
          if (showCoinsOfferRef.current || showInsufficientBalanceRef.current) return;
          const stillWelcome = await AsyncStorage.getItem('pendingWelcomePopup');
          if (stillWelcome === 'true') return;
          const stillPendingLogin = await AsyncStorage.getItem('pendingEmptyWalletSimOnLogin');
          if (stillPendingLogin !== 'true') return;

          await AsyncStorage.removeItem('pendingEmptyWalletSimOnLogin');
          await AsyncStorage.setItem(`hasTriggeredFirstLoginSim_${uid}`, 'true');
          await AsyncStorage.setItem(`lastEmptyWalletSimAt_${uid}`, String(Date.now()));

          const pool = promoConfigRef.current?.sampleCallerPool || [];
          const picked = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;
          const resolvedName = (sim.callerName && sim.callerName.trim()) || picked?.name || 'Pooja';
          const resolvedAvatar =
            sim.callerName && sim.callerName.trim()
              ? String(sim.callerAvatarIndex ?? 2)
              : String(picked?.avatarIndex ?? sim.callerAvatarIndex ?? 2);

          socketService.triggerLocalEvent('simulated_incoming_call', {
            callId: `sim_${Date.now()}`,
            callerName: resolvedName,
            avatarIndex: resolvedAvatar,
            gender: picked?.gender || 'Female',
            callType: sim.callType || 'audio',
            popupTitle: sim.popupTitle || 'Oops! Low Balance',
            popupMessage: sim.popupMessage || "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.",
            ctaText: sim.ctaText || 'Recharge ₹49 Now',
            offerCoins: Number(sim.offerCoins) || 75,
            rechargeAmount: Number(sim.rechargeAmount) || 49,
            benefitAmount: Number(sim.benefitAmount) || 59,
            packageId: sim.offerPackageId || '14',
            googleProductId: sim.offerGoogleProductId || 'mingo_coins_75',
          });
        } catch (err) {
          console.log('[Home] Simulated incoming call trigger error:', err?.message);
        }
      }, delayMs);
    } catch (e) {
      console.log('[Home] Empty wallet simulation check error:', e?.message);
    } finally {
      simSchedulingRef.current = false;
    }
  }, []);

  const checkPostCallMarketingPopup = useCallback(async () => {
    try {
      const pendingPromo = await AsyncStorage.getItem('pendingPostCallPromo');
      if (pendingPromo !== 'true') return;
      await AsyncStorage.removeItem('pendingPostCallPromo');

      const pendingWelcome = await AsyncStorage.getItem('pendingWelcomePopup');
      if (pendingWelcome === 'true') return;

      const mp = promoConfigRef.current?.marketingPopup || {
        enabled: true,
        showAfterCall: true,
        callFrequency: 1,
        cooldownMinutes: 0,
      };
      if (mp.enabled === false || mp.showAfterCall === false) return;

      const countStr = await AsyncStorage.getItem('postCallCompletedCount');
      const nextCount = (countStr ? parseInt(countStr, 10) : 0) + 1;
      await AsyncStorage.setItem('postCallCompletedCount', String(nextCount));

      const freq = Math.max(1, Number(mp.callFrequency) || 1);
      if (nextCount % freq !== 0) return;

      const cooldownMs = Math.max(0, Number(mp.cooldownMinutes) || 0) * 60 * 1000;
      if (cooldownMs > 0) {
        const lastShownStr = await AsyncStorage.getItem('lastMarketingPopupAt');
        const lastShown = lastShownStr ? parseInt(lastShownStr, 10) : 0;
        if (lastShown && Date.now() - lastShown < cooldownMs) return;
      }

      await AsyncStorage.setItem('lastMarketingPopupAt', String(Date.now()));
      showCoinsOfferRef.current = true;
      setShowCoinsOffer(true);
    } catch (e) {
      console.log('[Home] Post-call marketing popup check error:', e?.message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      isScreenFocusedRef.current = true;
      (async () => {
        await loadRealData();
        if (cancelled) return;
        await checkPostCallMarketingPopup();
        if (!cancelled) {
          maybeTriggerEmptyWalletSim();
        }
      })();
      return () => {
        cancelled = true;
        isScreenFocusedRef.current = false;
        if (simTimerRef.current) {
          clearTimeout(simTimerRef.current);
          simTimerRef.current = null;
        }
      };
    }, [loadRealData, checkPostCallMarketingPopup, maybeTriggerEmptyWalletSim])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadRealData();
    setRefreshing(false);
  }, [loadRealData]);

  const fetchUnreadNotifications = useCallback(async () => {
    try {
      const res = await notificationAPI.getNotifications(1, 20);
      const list = res?.data?.notifications || [];
      setHasUnreadNotifications(list.some(n => !n.isRead));
    } catch (e) {
      console.log('Failed to fetch unread notifications:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchUnreadNotifications();
    }, [fetchUnreadNotifications])
  );

  useEffect(() => {
    if (discountTimeLeft <= 0) return;
    const interval = setInterval(() => {
      setDiscountTimeLeft(prev => {
        if (prev <= 1) { clearInterval(interval); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [discountTimeLeft > 0]);

  
  
  
  useEffect(() => {
    const checkFirstSignup = async () => {
      try {
        // The TalkMingo "I Agree" popup is rendered by the root layout right after
        // (TukTuk: The TukTuk "I Agree" popup is rendered by the root layout right after)
        // login — defer every offer popup until the user has agreed so the
        // offers never stack underneath it.
        const pendingWelcome = await AsyncStorage.getItem('pendingWelcomePopup');
        if (pendingWelcome === 'true') return;

        let uid = 'default';
        try {
          const userStr = await AsyncStorage.getItem('user');
          if (userStr) {
            const u = JSON.parse(userStr);
            uid = u?._id || u?.id || 'default';
          }
        } catch (e) {}

        const hasSeenCoins =
          (await AsyncStorage.getItem(`hasSeenCoinsPopup_${uid}`)) ||
          (await AsyncStorage.getItem('hasSeenCoinsPopup'));
        const showLoginOffers = await AsyncStorage.getItem('showLoginOffers');

        if (!promoConfigRef.current) {
          try {
            const promoRes = await walletAPI.getPromoConfig();
            if (promoRes?.data) {
              promoConfigRef.current = promoRes.data;
            }
          } catch (promoErr) {}
        }

        // Always use the live balance from the server so the offer popup is
        // never shown to a user who already has coins in their wallet.
        let balance = balanceRef.current;
        try {
          const balRes = await walletAPI.getBalance();
          if (balRes?.data?.coins !== undefined) {
            balance = balRes.data.coins || 0;
            balanceRef.current = balance;
            hasLoadedBalanceRef.current = true;
          }
        } catch (e) {}

        const mp = promoConfigRef.current?.marketingPopup;
        const canShowLoginOffer = !mp || (mp.enabled !== false && mp.showOnLogin !== false);

        if (showLoginOffers === 'true') {
          await AsyncStorage.removeItem('showLoginOffers');
          // On every login the single bottom offer popup appears only for users
          // whose wallet balance is 0 (when enabled by Admin).
          if (balance === 0 && canShowLoginOffer) {
            showCoinsOfferRef.current = true;
            setShowCoinsOffer(true);
          } else if (balance === 0) {
            maybeTriggerEmptyWalletSim();
          }
        } else {
          if (!hasSeenCoins && isFirstPurchaseEligible && balance === 0 && canShowLoginOffer) {
            showCoinsOfferRef.current = true;
            setShowCoinsOffer(true);
          }
        }
      } catch (e) {
        console.log(e);
      }
    };
    
    if (isFirstPurchaseEligible !== null) {
      checkFirstSignup();
    }
  }, [isFirstPurchaseEligible, maybeTriggerEmptyWalletSim]);

  // The coin offer pops up right after the user taps "I Agree" on the welcome
  // popup (only for users whose wallet is at 0 coins and login offer is enabled).
  const maybeShowCoinsAfterWelcome = useCallback(async () => {
    await AsyncStorage.multiRemove(['welcomeCoinsOfferPending', 'showLoginOffers']).catch(() => {});
    if (!promoConfigRef.current) {
      try {
        const promoRes = await walletAPI.getPromoConfig();
        if (promoRes?.data) {
          promoConfigRef.current = promoRes.data;
        }
      } catch (promoErr) {}
    }
    let balance = balanceRef.current;
    try {
      const balRes = await walletAPI.getBalance();
      if (balRes?.data?.coins !== undefined) {
        balance = balRes.data.coins || 0;
        balanceRef.current = balance;
        hasLoadedBalanceRef.current = true;
      }
    } catch (e) {}
    const mp = promoConfigRef.current?.marketingPopup;
    const canShowLoginOffer = !mp || (mp.enabled !== false && mp.showOnLogin !== false);
    if (balance === 0 && canShowLoginOffer) {
      showCoinsOfferRef.current = true;
      setShowCoinsOffer(true);
    } else if (balance === 0) {
      maybeTriggerEmptyWalletSim();
    } else {
      await AsyncStorage.removeItem('pendingEmptyWalletSimOnLogin').catch(() => {});
    }
  }, [maybeTriggerEmptyWalletSim]);

  // Live trigger: the root layout fires this the moment the user agrees.
  useEffect(() => {
    const handleWelcomeAgreed = () => maybeShowCoinsAfterWelcome();
    socketService.on('welcome_agreed', handleWelcomeAgreed);
    return () => socketService.off('welcome_agreed', handleWelcomeAgreed);
  }, [maybeShowCoinsAfterWelcome]);

  // Fallback: if the user agreed while on another screen, pick up the pending
  // coins-offer flag the next time they visit the home tab.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        const pendingCoins = await AsyncStorage.getItem('welcomeCoinsOfferPending');
        if (pendingCoins === 'true') {
          maybeShowCoinsAfterWelcome();
        }
      })();
    }, [maybeShowCoinsAfterWelcome])
  );

  
  useEffect(() => {
    const handleAppOpenCount = async () => {
      try {
        const countStr = await AsyncStorage.getItem('appOpenCount');
        let count = countStr ? parseInt(countStr, 10) : 0;
        count += 1;
        await AsyncStorage.setItem('appOpenCount', count.toString());
      } catch (e) {}
    };
    handleAppOpenCount();
  }, []);

  const handleAppStateChange = (nextAppState) => {
    if (nextAppState === 'active') {
      console.log('[Home] App came to foreground, refreshing data...');
      loadRealData();
    }
  };
  
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [loadRealData]);

  const handleCoinsClose = async () => {
    showCoinsOfferRef.current = false;
    setShowCoinsOffer(false);
    await AsyncStorage.multiRemove(['showLoginOffers', 'welcomeCoinsOfferPending']).catch(() => {});
    try {
      const userStr = await AsyncStorage.getItem('user');
      const u = userStr ? JSON.parse(userStr) : null;
      const uid = u?._id || u?.id;
      if (uid) {
        await AsyncStorage.setItem(`hasSeenCoinsPopup_${uid}`, 'true');
      }
    } catch (e) {}
    await AsyncStorage.setItem('hasSeenCoinsPopup', 'true');
    maybeTriggerEmptyWalletSim();
  };

  const handleAddCoins = async () => {
    showCoinsOfferRef.current = false;
    setShowCoinsOffer(false);
    await AsyncStorage.multiRemove(['showLoginOffers', 'welcomeCoinsOfferPending']).catch(() => {});
    try {
      const userStr = await AsyncStorage.getItem('user');
      const u = userStr ? JSON.parse(userStr) : null;
      const uid = u?._id || u?.id;
      if (uid) {
        await AsyncStorage.setItem(`hasSeenCoinsPopup_${uid}`, 'true');
      }
    } catch (e) {}
    await AsyncStorage.setItem('hasSeenCoinsPopup', 'true');
    const offerProductId = topOffer?.googleProductId || 'mingo_coins_80_offer';
    const offerCoins = Number(topOffer?.coins || 80);
    startDirectPurchase({
      productId: offerProductId,
      coins: offerCoins,
      offerToken: topOffer?.offerToken || null,
      onSuccess: ({ newBalance }) => {
        if (typeof newBalance === 'number') {
          balanceRef.current = newBalance;
          setCoinBalance(newBalance);
        }
      },
    });
  };

  
  const [showInsufficientBalance, setShowInsufficientBalance] = useState(false);
  useEffect(() => {
    showInsufficientBalanceRef.current = showInsufficientBalance;
  }, [showInsufficientBalance]);
  const handleCallPress = (listener, callType = 'audio') => {
    // Block video call if listener disabled video
    if (listener && callType === 'video' && listener.videoEnabled !== true) {
      return;
    }

    // Minimum: audio=10 coins/min, video=40 coins/min
    const minCoins = callType === 'video' ? 40 : 10;
    
    if (coinBalance < minCoins) {
      setShowInsufficientBalance(true);
      return;
    }

    if (listener) {
      const listenerId = String(listener.id || listener._id || listener.userId || '');
      const name = listener.name || listener.displayName || 'Listener';
      const avatarIndex = String(listener.avatarIndex !== undefined && listener.avatarIndex !== null ? listener.avatarIndex : '0');
      const gender = String(listener.gender || 'Female');

      console.log('[HomeScreen] Initiating direct call:', { listenerId, name, callType, avatarIndex, gender });

      // Direct call
      router.push({
        pathname: '/(call)/connecting',
        params: {
          name,
          callType,
          callId: `call_${Date.now()}`,
          roomId: `room_${Date.now()}`,
          listenerId,
          avatarIndex,
          gender
        }
      });
    } else {
      console.log('[HomeScreen] Initiating random call:', { callType });
      // Random call — show the dedicated matching screen first
      router.push({
        pathname: '/(call)/finding-listener',
        params: {
          callType,
          isRandom: 'true'
        }
      });
    }
  };

  
  const cardsPerPage = 2;
  const totalPages = Math.ceil(bestChoiceData.length / cardsPerPage);

  const onCarouselScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
    { useNativeDriver: false }
  );

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      const middleItem = viewableItems[Math.floor(viewableItems.length / 2)];
      if (middleItem) {
        setActiveSlide(Math.floor(middleItem.index / cardsPerPage));
      }
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;  const [showBottomBar, setShowBottomBar] = useState(true);
  const bottomBarAnim = useRef(new Animated.Value(0)).current;

  const scrollViewRef = useRef(null);

  const handleScroll = (event) => {
    const { contentOffset } = event.nativeEvent;
    const y = contentOffset.y;
    const isScrolledDown = y > 50;

    if (isScrolledDown && showBottomBar) {
      setShowBottomBar(false);
      Animated.timing(bottomBarAnim, { toValue: 100, duration: 200, useNativeDriver: true }).start();
    } else if (!isScrolledDown && !showBottomBar) {
      setShowBottomBar(true);
      Animated.spring(bottomBarAnim, { toValue: 0, friction: 6, useNativeDriver: true }).start();
    }
  };

  const handleProfilePress = (id) => {
    router.push({ pathname: '/listener-profile/[id]', params: { id } });
  };

  const renderMingoMatesItem = useCallback(({ item }) => (
    // TukTuk alias kept for reference: renderTukTukMatesItem
    <View style={{ marginRight: wp(3) }}>
      <PeopleCard 
        item={item} 
        onCallPress={(type) => handleCallPress(item, type)} 
        onChatPress={() => {
          router.push({
            pathname: '/(chat)/chat',
            params: {
              name: item.name,
              id: item.id,
              avatarIndex: item.avatarIndex || '0',
              gender: item.gender || 'Female',
            },
          });
        }}
        onProfilePress={() => handleProfilePress(item.id)} 
      />
    </View>
  ), [router, handleCallPress, handleProfilePress]);

  // Skeleton loading UI
  if (loading && bestChoiceData.length === 0 && peopleData.length === 0) {
    return <HomeSkeleton />;
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="light" />

      {}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={BRAND.splashLogo}
            // TukTuk: source={require('../../images/tuktuk_horizontal.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
          {discountTimeLeft > 0 && coinBalance === 0 && (
            <TouchableOpacity
              style={styles.timerCapsule}
              activeOpacity={0.7}
              onPress={() => setShowCoinsOffer(true)}
            >
              <Ionicons name="timer-outline" size={14} color="#F59E0B" />
              <Text style={styles.timerCapsuleText}>
                {`${String(Math.floor(discountTimeLeft / 3600)).padStart(2,'0')}:${String(Math.floor((discountTimeLeft % 3600) / 60)).padStart(2,'0')}:${String(discountTimeLeft % 60).padStart(2,'0')}`}
              </Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.coinBadge}
            activeOpacity={0.7}
            onPress={() => router.push('/balance')}
          >
            <Image
              source={require('../../images/coin_icon.png')}
              style={styles.coinIcon}
              resizeMode="contain"
            />
            <Text style={styles.coinCount}>{coinBalance}</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.notificationBtn} 
            activeOpacity={0.7}
            onPress={() => {
              setHasUnreadNotifications(false);
              setShowNotifications(true);
            }}
          >
            <Ionicons name="notifications-outline" size={24} color="#fff" />
            {hasUnreadNotifications && <View style={styles.notifDot} />}
          </TouchableOpacity>
        </View>
      </View>

      {}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={true}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#3B82F6"
            colors={['#3B82F6', '#8B5CF6']}
          />
        }
      >
        <AdSlider ads={ads} intervalSec={sliderInterval} />
        {}
        {/* TalkMingo Mates (TukTuk: TukTuk Mates) — rendered only when at least one best-choice listener
            is online. Never shows offline cards, and hides entirely (header
            included) when none are online. */}
        {bestChoiceData.length > 0 && (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{BRAND.matesTitle}</Text>
              {/* TukTuk: <Text style={styles.sectionTitle}>TukTuk Mates</Text> */}
            </View>

            {/* TalkMingo Mates (TukTuk: TukTuk Mates) Horizontal Cards (Same size as People cards) */}
            <FlatList
              ref={flatListRef}
              data={bestChoiceData}
              renderItem={renderMingoMatesItem}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tuktukMatesCarouselContainer}
              decelerationRate="fast"
              scrollEventThrottle={16}
            />
          </>
        )}

        {}
        <Text style={styles.sectionTitle}>People</Text>

        {/* People 1-Column Vertical List Container */}
        <View style={styles.peopleGridContainer}>
          <View style={styles.peopleListContainer}>
            {peopleData.length === 0 ? (
              <View style={styles.emptyPeopleContainer}>
                <Ionicons name="people-outline" size={40} color="#374151" />
                <Text style={styles.emptyPeopleText}>No listeners found.</Text>
              </View>
            ) : (
              peopleData.map((item) => (
                <PeopleListItem 
                  key={item.id} 
                  item={item} 
                  onCallPress={(type) => handleCallPress(item, type)} 
                  onChatPress={() => {
                    router.push({
                      pathname: '/(chat)/chat',
                      params: {
                        name: item.name,
                        id: item.id,
                        avatarIndex: item.avatarIndex || '0',
                        gender: item.gender || 'Female'
                      }
                    });
                  }}
                  onProfilePress={() => handleProfilePress(item.id)} 
                />
              ))
            )}
          </View>
        </View>

        {}
        <View style={{ height: vs(20) }} />
      </ScrollView>

      {}
      {/* Fixed Bottom Find Me Button */}
      {!showCoinsOffer && (
        <Animated.View
          style={[
            styles.findMeContainer,
            { bottom: insets.bottom + hp(2), transform: [{ translateY: bottomBarAnim }] },
          ]}
          pointerEvents="box-none"
        >
          <LinearGradient
            colors={['#2563EB', '#1D4ED8', '#0F172A']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.findMeButton}
          >
            <View style={styles.findMeContent}>
              <View style={styles.findMeLeft}>
                <Ionicons name="sparkles" size={wp(4.2)} color="#93C5FD" />
                <Text style={styles.findMeText}>Find me the right one</Text>
              </View>
              <View style={styles.findMeActions}>
                <TouchableOpacity
                  style={styles.findMeCallBtn}
                  activeOpacity={0.8}
                  onPress={() => handleCallPress(null, 'audio')}
                  accessibilityLabel="Audio Call match"
                >
                  <Ionicons name="call" size={wp(4.5)} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.findMeCallBtn}
                  activeOpacity={0.8}
                  onPress={() => handleCallPress(null, 'video')}
                  accessibilityLabel="Video Call match"
                >
                  <Ionicons name="videocam" size={wp(4.5)} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
          </LinearGradient>
        </Animated.View>
      )}

      {}
      <CoinsOfferPopup
        visible={showCoinsOffer}
        onClose={handleCoinsClose}
        onAddCoins={handleAddCoins}
        timeLeft={discountTimeLeft}
        offerData={topOffer}
      />
      <NotificationsPopup
        visible={showNotifications}
        onClose={() => {
          setShowNotifications(false);
          fetchUnreadNotifications();
        }}
      />
      <InsufficientBalancePopup
        visible={showInsufficientBalance}
        onClose={() => setShowInsufficientBalance(false)}
        onBuyCoins={() => {
          setShowInsufficientBalance(false);
          router.push('/balance');
        }}
        balance={coinBalance}
      />
      <NotificationsPopup
        visible={showNotifications}
        onClose={() => {
          setShowNotifications(false);
          fetchUnreadNotifications();
        }}
      />
      <PaymentStateOverlay
        visible={paymentOverlay.visible}
        state={paymentOverlay.state}
        coins={paymentOverlay.coins}
        newBalance={paymentOverlay.newBalance}
        errorMessage={paymentOverlay.errorMessage}
        onViewWallet={() => {
          closeOverlay();
          router.push('/balance');
        }}
        onBackToHome={closeOverlay}
        onTryAgain={retryPurchase}
        onClose={closeOverlay}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  avatar: {
    width: wp(10),
    height: wp(10),
    borderRadius: wp(5),
    borderWidth: 2,
    borderColor: '#EC4899',
  },
  logoImage: {
    width: wp(34),
    height: hp(4),
  },
  coinBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: wp(5),
    paddingHorizontal: wp(2.8),
    paddingVertical: hp(0.5),
    gap: wp(1.2),
    borderWidth: 1,
    borderColor: '#333',
  },
  coinIcon: {
    width: wp(4.2),
    height: wp(4.2),
  },
  coinCount: {
    fontSize: wp(3.2),
    color: '#fff',
    fontFamily: 'Inter_700Bold',
    includeFontPadding: false,
  },
  timerCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: wp(5),
    paddingHorizontal: wp(2.5),
    paddingVertical: hp(0.5),
    gap: wp(1),
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  timerCapsuleText: {
    fontSize: wp(2.8),
    color: '#F59E0B',
    fontFamily: 'Inter_700Bold',
  },
  notificationBtn: {
    width: wp(10),
    height: wp(10),
    borderRadius: wp(5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDot: {
    position: 'absolute',
    top: wp(1.2),
    right: wp(1.2),
    width: wp(2.5),
    height: wp(2.5),
    borderRadius: wp(1.25),
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#000',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: hp(10),
  },
  sectionTitle: {
    fontSize: wp(5.5),
    fontWeight: '800',
    color: '#fff',
    fontFamily: 'Inter_900Black',
    paddingHorizontal: wp(4),
    marginTop: hp(1.5),
    marginBottom: hp(1.5),
  },
  carouselContainer: {
    paddingHorizontal: wp(4),
    gap: wp(4),
  },
  bestChoiceCardOuter: {
    width: wp(85),
  },
  bestChoiceGradientBorder: {
    borderRadius: wp(5),
    padding: 2.5,
  },
  bestChoiceCardInner: {
    borderRadius: wp(4.5),
    overflow: 'hidden',
    backgroundColor: '#111',
    height: hp(25),
  },
  bestChoiceImage: {
    width: '100%',
    height: '100%',
  },
  bestChoiceLiveBadgeWrapper: {
    position: 'absolute',
    top: hp(1.2),
    left: wp(2.5),
  },
  bestChoiceActionStack: {
    position: 'absolute',
    top: '30%',
    right: wp(1.5),
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: wp(5),
    paddingVertical: hp(1.2),
    paddingHorizontal: wp(1),
    gap: hp(1.5),
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  bestChoiceActionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bestChoiceNameRow: {
    position: 'absolute',
    bottom: hp(1.2),
    left: wp(2.5),
    right: wp(2.5),
    flexDirection: 'row',
    alignItems: 'center',
  },
  bestChoiceName: {
    fontSize: wp(3.5),
    color: '#fff',
    fontFamily: 'Inter_700Bold',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: wp(2),
    paddingHorizontal: wp(1.5),
    paddingVertical: hp(0.2),
    gap: wp(1),
  },
  liveDot: {
    width: wp(1.2),
    height: wp(1.2),
    borderRadius: wp(0.6),
    backgroundColor: '#22C55E',
  },
  liveText: {
    fontSize: wp(2.2),
    color: '#fff',
    fontFamily: 'Inter_700Bold',
  },
  verifiedBadge: {
    marginLeft: wp(1),
    justifyContent: 'center',
    alignItems: 'center',
    width: wp(4),
    height: wp(4),
  },
  verifiedBadgeBg: {
    position: 'absolute',
    width: wp(2),
    height: wp(2),
    backgroundColor: '#fff',
    borderRadius: wp(1),
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: hp(1.8),
    marginBottom: hp(1),
    gap: wp(1.5),
  },
  paginationDot: {
    width: wp(2),
    height: wp(2),
    borderRadius: wp(1),
    backgroundColor: '#333',
  },
  paginationDotActive: {
    backgroundColor: '#fff',
    width: wp(2.5),
    height: wp(2.5),
    borderRadius: wp(1.25),
  },
  peopleGridContainer: {
    position: 'relative',
  },
  peopleListContainer: {
    paddingHorizontal: wp(4),
    gap: hp(1.5),
  },
  peopleListItemWrapper: {
    width: '100%',
  },
  peopleListItemCard: {
    backgroundColor: '#111116',
    borderRadius: wp(4.5),
    padding: wp(3.5),
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  peopleListTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp(1.5),
    gap: wp(3),
  },
  peopleListAvatar: {
    width: wp(14),
    height: wp(14),
    borderRadius: wp(7),
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.5)',
  },
  peopleListMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  peopleListNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.5),
    marginBottom: hp(0.3),
  },
  peopleListName: {
    fontSize: wp(4),
    color: '#fff',
    fontFamily: 'Inter_700Bold',
  },
  peopleListStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(1.5),
  },
  peopleListStatusDot: {
    width: wp(2.2),
    height: wp(2.2),
    borderRadius: wp(1.1),
  },
  peopleListStatusText: {
    fontSize: wp(3.2),
    color: '#9CA3AF',
    fontFamily: 'Inter_500Medium',
  },
  peopleListActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  peopleListActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp(1),
    borderRadius: wp(3.5),
    gap: wp(1.5),
    borderWidth: 1,
  },
  peopleListActionBtnActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.22)',
    borderColor: 'rgba(99, 102, 241, 0.45)',
  },
  peopleListActionBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  peopleListActionText: {
    fontSize: wp(3.3),
    fontFamily: 'Inter_600SemiBold',
  },
  peopleListActionTextActive: {
    color: '#ffffff',
  },
  peopleListActionTextDisabled: {
    color: '#6B7280',
  },
  emptyCardContainer: {
    height: hp(30),
    width: wp(90),
    marginHorizontal: wp(5),
    backgroundColor: '#0A0A0A',
    borderRadius: wp(6),
    borderWidth: 1,
    borderColor: '#1F2937',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp(1.2),
  },
  emptyCardText: {
    color: '#6B7280',
    fontSize: wp(3.5),
    fontFamily: 'Inter_500Medium',
  },
  emptyPeopleContainer: {
    width: '100%',
    paddingVertical: hp(5),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A0A0A',
    borderRadius: wp(6),
    borderWidth: 1,
    borderColor: '#1F2937',
    borderStyle: 'dashed',
  },
  emptyPeopleText: {
    color: '#6B7280',
    fontSize: wp(3.5),
    fontFamily: 'Inter_500Medium',
    marginTop: hp(1),
  },
  findMeContainer: {
    position: 'absolute',
    left: wp(4),
    right: wp(4),
    zIndex: 50,
  },
  findMeButton: {
    borderRadius: wp(7),
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
    overflow: 'hidden',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  findMeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: hp(1.1),
    paddingHorizontal: wp(4),
  },
  findMeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
    flex: 1,
  },
  findMeText: {
    fontSize: wp(3.7),
    color: '#fff',
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.2,
  },
  findMeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  findMeCallBtn: {
    width: wp(9.5),
    height: wp(9.5),
    borderRadius: wp(4.75),
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  peopleCardWrapper: {
    width: wp(42),
  },
  peopleCard: {
    borderRadius: wp(4.5),
    overflow: 'hidden',
    backgroundColor: '#111',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    marginTop: hp(0.8),
    marginBottom: hp(0.8),
  },
  // Brand-neutral / TalkMingo carousel style (key kept as tuktukMatesCarouselContainer for backward compat)
  tuktukMatesCarouselContainer: {
    paddingHorizontal: wp(4),
    paddingBottom: hp(0.8),
  },
  peopleImageContainer: {
    width: '100%',
    height: hp(20),
    position: 'relative',
    overflow: 'hidden',
  },
  peopleImage: {
    width: '100%',
    height: '100%',
  },
  peopleNameGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: hp(8),
  },
  peopleLiveBadgeWrapper: {
    position: 'absolute',
    top: hp(1.2),
    left: wp(2.5),
  },
  peopleNameRow: {
    position: 'absolute',
    bottom: hp(1),
    left: wp(2.5),
    right: wp(2.5),
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  peopleName: {
    fontSize: wp(3.5),
    color: '#fff',
    fontFamily: 'Inter_700Bold',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    flexShrink: 1,
  },
  peopleActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: hp(1.2),
    paddingHorizontal: wp(3),
    backgroundColor: '#111',
  },
  peopleActionBtn: {
    width: wp(9),
    height: wp(9),
    borderRadius: wp(4.5),
    backgroundColor: '#1C1C1C',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },

  
});
