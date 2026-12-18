import { Stack, useRouter, usePathname } from 'expo-router';
import { useEffect, useState, useRef, useCallback } from 'react';
import { ThemeProvider, DarkTheme } from '@react-navigation/native';
import { 
  useFonts, 
  Inter_900Black,
  Inter_700Bold,
  Inter_500Medium,
  Inter_400Regular 
} from '@expo-google-fonts/inter';
import { Merriweather_700Bold_Italic } from '@expo-google-fonts/merriweather';
import { 
  PlayfairDisplay_700Bold_Italic, 
  PlayfairDisplay_400Regular_Italic 
} from '@expo-google-fonts/playfair-display';
import { View, ActivityIndicator, Alert, AppState, Platform, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  dismissCallNotification,
  ensureAndroidNotificationChannels,
  presentLocalSystemNotification,
  buildPayoutNotificationKey,
  markSystemNotificationSeen,
} from '../utils/notifications';
import { socketService } from '../utils/socket';
import { incomingCallNative, onIncomingCallAction } from '../utils/incomingCall';
import { callAPI, walletAPI, clearLocalAuthSession } from '../utils/api';
import { iapService } from '../utils/iap';
import IncomingCallPopup from '../components/shared/IncomingCallPopup';
import CallCancelledPopup from '../components/shared/CallCancelledPopup';
import InsufficientBalancePopup from '../components/shared/InsufficientBalancePopup';
import WelcomePopup from '../components/shared/WelcomePopup';
import PaymentStateOverlay from '../components/shared/PaymentStateOverlay';
import { useDirectPlayPurchase } from '../utils/useDirectPlayPurchase';
import { BRAND } from '../utils/brand';



function RootLayout() {
  const router = useRouter();
  const [loaded] = useFonts({
    Inter_900Black,
    Inter_700Bold,
    Inter_500Medium,
    Inter_400Regular,
    'Merriweather-Italic': Merriweather_700Bold_Italic,
    'Playfair-Italic': PlayfairDisplay_400Regular_Italic,
    'Playfair-Bold-Italic': PlayfairDisplay_700Bold_Italic,
  });

  // ── Global incoming-call overlay ──────────────────────────────────────────
  // Mounted at the root so the popup appears on EVERY screen (tabs, chat,
  // profile, wallet, ...) — not just inside the tab navigators.
  const [incomingCalls, setIncomingCalls] = useState([]);
  const [callCancelledVisible, setCallCancelledVisible] = useState(false);
  // Recharge gate: user tried to answer a call without enough coins
  const [rechargeGate, setRechargeGate] = useState(null); // { callerName, callType, minCoins, balance }

  // ── Welcome / "I Agree" popup ─────────────────────────────────────────────
  // Shows on EVERY login for regular users (never for listeners/admins). The
  // auth screens set `pendingWelcomePopup` right after a successful login; we
  // render it here at the root so it appears on whatever screen the user lands
  // on first — home, chat (active-session redirect), etc.
  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
  const pathname = usePathname();
  const {
    paymentOverlay,
    startDirectPurchase,
    retryPurchase,
    closeOverlay,
  } = useDirectPlayPurchase();

  useEffect(() => {
    const checkWelcome = async () => {
      try {
        const pending = await AsyncStorage.getItem('pendingWelcomePopup');
        if (pending !== 'true') return;

        // Only regular users see it — never listeners or admins
        const userData = await AsyncStorage.getItem('user');
        if (!userData) return;
        const user = JSON.parse(userData);
        const role = String(user.role || 'USER').toUpperCase();
        if (role.includes('LISTENER') || role.includes('ADMIN')) return;

        // Don't interrupt the auth / onboarding screens themselves. (Listeners
        // are already excluded by the role check above.)
        const p = pathname || '';
        if (/welcome|login|signup|role-selection|gender|language|onboarding|voice-id|verification|banned/i.test(p)) return;

        // Display the mandatory popup (flag is cleared in handleWelcomeAgree once agreed)
        setShowWelcomePopup(true);
      } catch (e) {
        console.log('[RootLayout] Welcome popup check error:', e);
      }
    };
    checkWelcome();
  }, [pathname]);

  // ── Global Overlay Permissions Check ──────────────────────────────────────
  // Checks and requests 'Display over other apps' overlay permission for all
  // users so call pages and media sharing continue working smoothly when backgrounded.
  useEffect(() => {
    const checkOverlayPermission = async () => {
      if (Platform.OS !== 'android') return;
      try {
        const userData = await AsyncStorage.getItem('user');
        if (!userData) return;
        const hasOverlay = await incomingCallNative.hasOverlayPermission();
        if (!hasOverlay) {
          const alreadyDismissed = await AsyncStorage.getItem('overlay_perm_dismissed');
          if (!alreadyDismissed) {
            Alert.alert(
              'Display Over Other Apps Permission Required',
              `To keep calls active and allow background audio and video sharing when using other apps, ${BRAND.name} requires the "Display over other apps" permission.`,
              // TukTuk: 'To keep calls active and allow background audio and video sharing when using other apps, TukTuk requires the "Display over other apps" permission.',
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                  onPress: () => AsyncStorage.setItem('overlay_perm_dismissed', 'true'),
                },
                {
                  text: 'Enable in Settings',
                  onPress: () => incomingCallNative.requestOverlayPermission(),
                },
              ]
            );
          }
        }
      } catch (e) {
        console.log('[RootLayout] Permission check error:', e);
      }
    };
    checkOverlayPermission();
  }, [pathname]);

  const handleWelcomeAgree = useCallback(async () => {
    setShowWelcomePopup(false);
    await AsyncStorage.removeItem('pendingWelcomePopup');
    // Preserve the existing flow: after agreeing, users with an empty wallet
    // get the coins offer on the home screen.
    let balance = 0;
    try {
      const balRes = await walletAPI.getBalance();
      balance = balRes?.data?.coins ?? 0;
    } catch (e) {
      console.log('[RootLayout] Balance check after welcome agree:', e);
    }
    if (balance === 0) {
      await AsyncStorage.setItem('welcomeCoinsOfferPending', 'true');
    }
    // Live signal for the home screen (if it's currently mounted underneath).
    socketService.triggerLocalEvent('welcome_agreed');
  }, []);

  const incomingCallsRef = useRef([]);
  const handledCallIdsRef = useRef(new Set());
  useEffect(() => {
    incomingCallsRef.current = incomingCalls;
  }, [incomingCalls]);

  const handleAcceptCall = useCallback(async (acceptedCall) => {
    const callId = String(acceptedCall.callId || acceptedCall.sessionId || acceptedCall.id || acceptedCall._id || '');
    if (!callId) {
      console.log('[RootLayout] Cannot accept call — missing callId/sessionId in acceptedCall payload:', acceptedCall);
      return;
    }
    handledCallIdsRef.current.add(callId);
    if (acceptedCall.callId) handledCallIdsRef.current.add(String(acceptedCall.callId));
    if (acceptedCall.sessionId) handledCallIdsRef.current.add(String(acceptedCall.sessionId));
    if (acceptedCall.roomId) handledCallIdsRef.current.add(String(acceptedCall.roomId));
    setIncomingCalls([]);

    // Simulated empty-wallet call: disconnect immediately once answered and show Admin promo popup
    if (acceptedCall.isSimulated) {
      incomingCallNative.stopIncomingCall();
      setRechargeGate({
        callerName: acceptedCall.callerName || 'Listener',
        callType: acceptedCall.callType || 'audio',
        balance: 0,
        isSimulatedPromo: true,
        title: acceptedCall.popupTitle || 'Oops! Low Balance',
        subtitle: acceptedCall.popupMessage || "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.",
        buttonLabel: acceptedCall.ctaText || 'Recharge ₹49 Now',
        offerCoins: Number(acceptedCall.offerCoins) || 75,
        offerOriginalPrice: Number(acceptedCall.benefitAmount) || 59,
        offerPrice: Number(acceptedCall.rechargeAmount) || 49,
        packageId: acceptedCall.packageId || '14',
        googleProductId: acceptedCall.googleProductId || 'mingo_coins_75',
      });
      return;
    }

    // Ensure socket is connected before emitting events
    await socketService.connect();

    // A native call card may still be ringing (accept happened from the
    // background/killed card) — dismiss it and the shade notification.
    incomingCallNative.stopIncomingCall();

    const { callerId, callerName, callType, roomId, avatarIndex, gender } = acceptedCall;

    let session;
    try {
      // Validate that the session is still active
      const sessionRes = await callAPI.getSession(callId);
      session = sessionRes?.data;
      if (!session || session.status === 'cancelled' || session.status === 'completed') {
        setCallCancelledVisible(true);
        setIncomingCalls(prev => prev.filter(c => (c.callId || c.sessionId || c.id || c._id) !== callId));
        return;
      }
    } catch (err) {
      console.log('Error validating session before accept:', err);
      Alert.alert('Call Unavailable', 'This call is no longer available.', [{ text: 'OK' }]);
      setIncomingCalls(prev => prev.filter(c => (c.callId || c.sessionId || c.id || c._id) !== callId));
      return;
    }

    // Determine own role — users pay per call (recharge gate), listeners don't
    let myRole = 'USER';
    let myUserId = '';
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const u = JSON.parse(userData);
        myRole = u.role || 'USER';
        myUserId = u._id || u.id || '';
      }
    } catch (e) {}

    if (myRole === 'USER') {
      // ── Recharge gate: a call must not proceed without enough coins ──
      const minCoins = callType === 'video' ? 40 : 10;
      let balance = 0;
      try {
        const balRes = await walletAPI.getBalance();
        balance = balRes?.data?.coins ?? 0;
      } catch (e) {
        console.log('Error fetching balance before accept:', e);
      }
      if (balance < minCoins) {
        // Decline the call so the caller is not left hanging, then prompt recharge
        socketService.emit('call_rejected', {
          userId: callerId,
          sessionId: callId,
          reason: 'insufficient_balance',
        });
        setIncomingCalls(prev => prev.filter(c => (c.callId || c.sessionId || c.id || c._id) !== callId));
        setRechargeGate({ callerName, callType, minCoins, balance });
        return;
      }
    }

    // Automatically reject all other active requests (excluding current call and current caller)
    incomingCallsRef.current
      .filter(c => {
        const otherId = c.callId || c.sessionId || c.id || c._id;
        const isSameCall = otherId === callId;
        const isSameCaller = c.callerId === callerId;
        return !isSameCall && !isSameCaller;
      })
      .forEach(otherCall => {
        const otherId = otherCall.callId || otherCall.sessionId || otherCall.id || otherCall._id;
        if (otherCall.callerId && otherId) {
          socketService.emit('call_rejected', {
            userId: otherCall.callerId,
            sessionId: otherId,
            reason: 'busy',
          });
        }
      });

    const agoraAppIdVal = session?.agoraAppId || acceptedCall?.agoraAppId;
    const agoraTokenVal = session?.agoraToken || acceptedCall?.agoraToken;

    // Notify caller we accepted — include session-scoped credentials so the
    // user's connecting screen has the latest Agora tokens (they may
    // differ from the initial startCall response if the backend regenerated
    // them).
    socketService.emit('call_accepted', {
      userId: callerId,
      sessionId: callId,
      roomId,
      ...(agoraAppIdVal ? { agoraAppId: agoraAppIdVal } : {}),
      ...(agoraTokenVal ? { agoraToken: agoraTokenVal } : {}),
    });

    setIncomingCalls([]);

    // Remove the incoming-call push notification from the system tray
    dismissCallNotification(acceptedCall);

    // Route to call screen
    const targetScreen = callType === 'video' ? '/(call)/video-call' : '/(call)/audio-call';
    router.push({
      pathname: targetScreen,
      params: {
        name: callerName,
        callId,
        roomId,
        // For a listener, listenerId is their OWN id (us); for a user, the
        // caller is the listener they're joining. userId is always the
        // CURRENT participant's own id — used as the Agora uid so both
        // sides always have unique ids in the call channel.
        ...(myRole === 'LISTENER'
          ? { listenerId: myUserId, userId: myUserId }
          : { listenerId: callerId }),
        avatarIndex,
        gender,
        callType,
        isIncoming: 'true',
        // Session-scoped Agora credentials for both audio and video calls
        ...(agoraAppIdVal ? { agoraAppId: String(agoraAppIdVal) } : {}),
        ...(agoraTokenVal ? { agoraToken: String(agoraTokenVal) } : {}),
      },
    });
  }, [router]);

  const handleRejectCall = useCallback(async (rejectedCall) => {
    if (!rejectedCall) return;
    const callId = rejectedCall.callId || rejectedCall.sessionId || rejectedCall.id || rejectedCall._id;
    if (callId) handledCallIdsRef.current.add(callId);
    // Dismiss any native card/notification still ringing
    incomingCallNative.stopIncomingCall();
    if (rejectedCall.isSimulated) {
      setIncomingCalls(prev => prev.filter(c => (c.callId || c.sessionId || c.id || c._id) !== callId));
      return;
    }
    // Fire REST reject call for instant server update
    if (callId) {
      callAPI.rejectCall(callId, 'busy').catch(err => {
        console.log('[RootLayout] REST callAPI.rejectCall error:', err.message);
      });
    }
    // Ensure socket is connected so the rejection reaches the caller
    await socketService.connect();
    socketService.emit('call_rejected', {
      userId: rejectedCall.callerId,
      sessionId: callId,
      reason: 'busy',
    });
    setIncomingCalls(prev => prev.filter(c => (c.callId || c.sessionId || c.id || c._id) !== callId));
  }, []);

  // Refs so the once-registered socket handlers always call the latest ones
  const handleAcceptCallRef = useRef(handleAcceptCall);
  const handleRejectCallRef = useRef(handleRejectCall);
  useEffect(() => {
    handleAcceptCallRef.current = handleAcceptCall;
    handleRejectCallRef.current = handleRejectCall;
  }, [handleAcceptCall, handleRejectCall]);

  // ── Native incoming-call card (background / killed app) ────────────────
  const handleNativeCallAction = useCallback(async (action, callData) => {
    if (!callData || !callData.callId) return;
    console.log('[RootLayout] Native call card action:', action, callData.callId);
    if (action === 'accept' || action === 'decline' || action === 'timeout') {
      handledCallIdsRef.current.add(callData.callId);
    }
    if (action === 'accept') {
      socketService.triggerLocalEvent('accept_incoming_call', callData);
    } else if (action === 'decline') {
      socketService.triggerLocalEvent('reject_incoming_call', callData);
    } else if (action === 'timeout') {
      console.log('[RootLayout] Native call card timed out:', callData.callId);
      incomingCallNative.stopIncomingCall();
      socketService.emit('call_rejected', {
        userId: callData.callerId,
        sessionId: callData.callId,
        reason: 'timeout',
      });
      setIncomingCalls(prev => prev.filter(c => c.callId !== callData.callId));
    } else if (action === 'open') {
      if (!handledCallIdsRef.current.has(callData.callId)) {
        socketService.triggerLocalEvent('incoming_call', callData);
      }
      try {
        const userData = await AsyncStorage.getItem('user');
        const u = userData ? JSON.parse(userData) : null;
        router.push(u?.role === 'LISTENER' ? '/(listener)' : '/(tabs)');
      } catch (roleErr) {
        router.push('/(listener)');
      }
    }
  }, [router]);

  const handleNativeCallActionRef = useRef(handleNativeCallAction);
  useEffect(() => {
    handleNativeCallActionRef.current = handleNativeCallAction;
  }, [handleNativeCallAction]);

  // Native card actions while the app is running in the background
  useEffect(() => {
    const unsubscribe = onIncomingCallAction((action, payload) => {
      handleNativeCallActionRef.current(action, payload);
    });
    return unsubscribe;
  }, []);

  const syncActiveIncomingCall = useCallback(async () => {
    try {
      const token = (await AsyncStorage.getItem('token')) || (await AsyncStorage.getItem('userToken'));
      if (!token) return;
      const res = await callAPI.getActiveIncomingCall();
      if (res?.data?.hasIncomingCall && res.data.callData) {
        const cid = String(res.data.callData.callId || res.data.callData.sessionId || '');
        if (!cid || handledCallIdsRef.current.has(cid)) return;
        console.log('[RootLayout] Found active incoming call from REST sync:', res.data.callData);
        setIncomingCalls(prev => {
          if (prev.some(c => String(c.callId || c.sessionId || c.id || c._id) === cid)) return prev;
          return [...prev, res.data.callData];
        });
      }
    } catch (e) {
      console.log('[RootLayout] Sync active incoming call error:', e.message);
    }
  }, []);

  // When the app returns to the foreground the in-app popup takes over from
  // the native card: stop the ringtone/card but keep the shade notification so
  // a call is never silently dropped if the socket missed the event.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        incomingCallNative.dismissCard();
        syncActiveIncomingCall();
      }
    });
    return () => subscription.remove();
  }, [syncActiveIncomingCall]);

  const isInCallScreen = !!(pathname && (
    pathname.includes('/(call)') ||
    pathname.includes('audio-call') ||
    pathname.includes('video-call') ||
    pathname.includes('connecting')
  ));
  const isInCallScreenRef = useRef(isInCallScreen);
  useEffect(() => {
    isInCallScreenRef.current = isInCallScreen;
  }, [isInCallScreen]);

  // Global socket listeners — show the incoming-call popup on every screen
  useEffect(() => {
    const handleIncomingCall = (callData) => {
      const cid = callData?.callId || callData?.sessionId || callData?._id || callData?.id;
      const rid = callData?.roomId;
      if (!cid || handledCallIdsRef.current.has(String(cid)) || (rid && handledCallIdsRef.current.has(String(rid)))) {
        console.log('[RootLayout] Ignoring incoming_call for already handled call:', cid);
        return;
      }
      if (isInCallScreenRef.current) {
        // If the call matches our handled set, do not auto-reject
        if (handledCallIdsRef.current.has(String(cid)) || (rid && handledCallIdsRef.current.has(String(rid)))) {
          console.log('[RootLayout] Ignoring incoming_call because cid matches active call:', cid);
          return;
        }
        console.log('[RootLayout] User is already in call screen, auto-rejecting DIFFERENT incoming call:', cid);
        handledCallIdsRef.current.add(String(cid));
        socketService.emit('call_rejected', {
          userId: callData.callerId,
          sessionId: cid,
          reason: 'busy',
        });
        return;
      }
      console.log('[RootLayout] Incoming call received:', callData);
      setIncomingCalls((prev) => {
        if (prev.some(c => (c.callId || c.sessionId || c.id || c._id) === cid)) return prev;
        return [...prev, callData];
      });
      if (AppState.currentState !== 'active') {
        incomingCallNative.showIncomingCall(callData);
      }
    };

    const dismissCallGlobal = (data) => {
      const cid = String(data?.callId || data?.sessionId || data?.id || data?._id || data?.roomId || '');
      console.log('[RootLayout] Dismiss call event received:', data, 'cid:', cid);
      if (cid) {
        handledCallIdsRef.current.add(cid);
        if (data?.callId) handledCallIdsRef.current.add(String(data.callId));
        if (data?.sessionId) handledCallIdsRef.current.add(String(data.sessionId));
        if (data?.roomId) handledCallIdsRef.current.add(String(data.roomId));
      }
      setIncomingCalls(prev => {
        if (!cid) return [];
        return prev.filter(c => {
          const id = String(c.callId || c.sessionId || c.id || c._id || c.roomId || '');
          return id !== cid;
        });
      });
      incomingCallNative.stopIncomingCall();
    };

    const handleAccountBanned = (data) => {
      console.log('[RootLayout] Account banned event received:', data);
      Alert.alert('Account Suspended', data.message || 'Your account has been suspended.', [
        {
          text: 'OK',
          onPress: async () => {
            await clearLocalAuthSession();
            router.replace('/banned');
          },
        },
      ]);
    };

    const handleAccountDeleted = async (data) => {
      console.log('[RootLayout] Account deleted event received:', data);
      handledCallIdsRef.current.clear();
      setIncomingCalls([]);
      setRechargeGate(null);
      incomingCallNative.stopIncomingCall();
      await clearLocalAuthSession();
      router.replace('/(auth)/login');
    };

    const handleAuthSessionChanged = async () => {
      handledCallIdsRef.current.clear();
      setIncomingCalls([]);
      setRechargeGate(null);
      const token = (await AsyncStorage.getItem('token')) || (await AsyncStorage.getItem('userToken'));
      if (token && process.env.EXPO_PUBLIC_API_URL) {
        incomingCallNative.saveCredentials(token, process.env.EXPO_PUBLIC_API_URL);
      }
      socketService.disconnect();
      await socketService.connect();
    };

    const handleAcceptLocal = (callData) => {
      console.log('[RootLayout] Accept call via local trigger:', callData);
      handleAcceptCallRef.current(callData);
    };

    const handleRejectLocal = (callData) => {
      console.log('[RootLayout] Reject call via local trigger:', callData);
      handleRejectCallRef.current(callData);
    };

    const handleSimulatedIncomingCall = (simData) => {
      if (!simData) return;
      if (AppState.currentState === 'background' || isInCallScreenRef.current) return;
      if (incomingCallsRef.current.length > 0) return;
      const cid = String(simData.callId || `sim_${Date.now()}`);
      if (handledCallIdsRef.current.has(cid)) return;
      setIncomingCalls([{
        callId: cid,
        roomId: `sim_room_${Date.now()}`,
        callerId: simData.callerId || 'sample_sim',
        callerName: simData.callerName || 'Pooja Sharma',
        avatarIndex: String(simData.avatarIndex ?? '2'),
        gender: simData.gender || 'Female',
        callType: simData.callType || 'audio',
        isSimulated: true,
        popupTitle: simData.popupTitle || 'Oops! Low Balance',
        popupMessage: simData.popupMessage || "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.",
        ctaText: simData.ctaText || 'Recharge ₹49 Now',
        offerCoins: Number(simData.offerCoins) || 75,
        rechargeAmount: Number(simData.rechargeAmount) || 49,
        benefitAmount: Number(simData.benefitAmount) || 59,
        packageId: simData.packageId || '14',
        googleProductId: simData.googleProductId || 'mingo_coins_75',
      }]);
    };

    const handleRegisterActiveCall = (data) => {
      const cid = String(data?.callId || data?.sessionId || '');
      const rId = String(data?.roomId || '');
      if (cid) handledCallIdsRef.current.add(cid);
      if (rId) handledCallIdsRef.current.add(rId);
    };

    const setup = async () => {
      const token = (await AsyncStorage.getItem('token')) || (await AsyncStorage.getItem('userToken'));
      if (token && process.env.EXPO_PUBLIC_API_URL) {
        incomingCallNative.saveCredentials(token, process.env.EXPO_PUBLIC_API_URL);
      }

      await ensureAndroidNotificationChannels();
      await socketService.connect();

      const handlePayoutNotification = (payload) => {
        if (!payload?.title || !payload?.body) return;
        const dedupKey = buildPayoutNotificationKey(payload);
        presentLocalSystemNotification({
          title: payload.title,
          body: payload.body,
          channelId: 'payouts',
          dedupKey,
          data: {
            type: 'payout',
            payoutId: payload.payoutId,
            status: payload.status,
            amount: payload.amount,
            transactionId: payload.transactionId || '',
            listenerMessage: payload.listenerMessage || '',
            url: payload.url || '/payout-history',
          },
        }).catch(() => {});
        DeviceEventEmitter.emit('payoutNotificationReceived', payload);
      };

      socketService.on('register_active_call_id', handleRegisterActiveCall);
      socketService.on('incoming_call', handleIncomingCall);
      socketService.on('call_cancelled', dismissCallGlobal);
      socketService.on('call_ended', dismissCallGlobal);
      socketService.on('call_rejected', dismissCallGlobal);
      socketService.on('call_auto_ended', dismissCallGlobal);
      socketService.on('call_validation_failed', dismissCallGlobal);
      socketService.on('account_banned', handleAccountBanned);
      socketService.on('account_deleted', handleAccountDeleted);
      socketService.on('auth_session_changed', handleAuthSessionChanged);
      socketService.on('accept_incoming_call', handleAcceptLocal);
      socketService.on('reject_incoming_call', handleRejectLocal);
      socketService.on('simulated_incoming_call', handleSimulatedIncomingCall);
      socketService.on('payout_notification', handlePayoutNotification);

      // Check server for any active ringing call
      await syncActiveIncomingCall();

      if (socketService.pendingAcceptCall) {
        const pending = socketService.pendingAcceptCall;
        socketService.pendingAcceptCall = null;
        handleAcceptCallRef.current(pending);
      } else if (socketService.pendingRejectCall) {
        const pending = socketService.pendingRejectCall;
        socketService.pendingRejectCall = null;
        handleRejectCallRef.current(pending);
      } else if (socketService.pendingIncomingCall) {
        const pending = socketService.pendingIncomingCall;
        socketService.pendingIncomingCall = null;
        if (pending?.callId && !handledCallIdsRef.current.has(pending.callId)) {
          setIncomingCalls((prev) => {
            if (prev.some(c => c.callId === pending.callId)) return prev;
            return [...prev, pending];
          });
        }
      }

      const pendingNative = await incomingCallNative.getPendingCallAction();
      if (pendingNative) {
        handleNativeCallActionRef.current(pendingNative.action, pendingNative.payload);
      }

      // Recover any Google Play purchases completed while the app was closed/backgrounded
      iapService.recoverPendingPurchases().catch(() => {});
    };

    setup();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        iapService.recoverPendingPurchases().catch(() => {});
      }
    });

    return () => {
      appStateSub.remove();
      iapService.dispose().catch(() => {});
      socketService.off('register_active_call_id', handleRegisterActiveCall);
      socketService.off('incoming_call', handleIncomingCall);
      socketService.off('call_cancelled', dismissCallGlobal);
      socketService.off('call_ended', dismissCallGlobal);
      socketService.off('call_rejected', dismissCallGlobal);
      socketService.off('call_auto_ended', dismissCallGlobal);
      socketService.off('call_validation_failed', dismissCallGlobal);
      socketService.off('account_banned', handleAccountBanned);
      socketService.off('account_deleted', handleAccountDeleted);
      socketService.off('auth_session_changed', handleAuthSessionChanged);
      socketService.off('accept_incoming_call', handleAcceptLocal);
      socketService.off('reject_incoming_call', handleRejectLocal);
      socketService.off('simulated_incoming_call', handleSimulatedIncomingCall);
      socketService.off('payout_notification');
    };
  }, [router]);

  useEffect(() => {
    const subscription = addNotificationReceivedListener((notification) => {
      try {
        const content = notification?.request?.content;
        const data = content?.data;
        if (!data) return;
        if (data.type === 'payout') {
          markSystemNotificationSeen(
            buildPayoutNotificationKey({
              payoutId: data.payoutId,
              status: data.status,
              title: content?.title,
            })
          );
          DeviceEventEmitter.emit('payoutNotificationReceived', data);
          return;
        }
        if (!data.callId) return;
        if (data.type === 'incoming_call') {
          if (handledCallIdsRef.current.has(data.callId)) return;
          if (AppState.currentState !== 'active') {
            incomingCallNative.showIncomingCall(data);
          }
          setIncomingCalls((prev) => {
            if (prev.some(c => c.callId === data.callId)) return prev;
            return [...prev, data];
          });
        } else if (data.type === 'call_cancelled') {
          const cid = data.callId || data.sessionId;
          if (cid) handledCallIdsRef.current.add(cid);
          incomingCallNative.stopIncomingCall();
          setIncomingCalls(prev => prev.filter(c => c.callId !== data.callId && c.callId !== data.sessionId));
        }
      } catch (e) {
        console.log('[RootLayout] Push-received handler error:', e.message);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const subscription = addNotificationResponseReceivedListener(async (response) => {
      try {
        const data = response.notification.request.content.data;
        console.log('[RootLayout] Notification tapped, data:', JSON.stringify(data));
        
        if (data?.type === 'incoming_call') {
          const actionId = response.actionIdentifier;
          if (actionId === 'accept') {
            console.log('[Expo] User clicked Accept button on call notification');
            socketService.triggerLocalEvent('accept_incoming_call', data);
          } else if (actionId === 'decline') {
            console.log('[Expo] User clicked Decline button on call notification');
            socketService.triggerLocalEvent('reject_incoming_call', data);
          } else {
            console.log('[Expo] User clicked call notification body');
            socketService.triggerLocalEvent('incoming_call', data);
          }
          // Land the user in the correct tab root for their role
          try {
            const userData = await AsyncStorage.getItem('user');
            const u = userData ? JSON.parse(userData) : null;
            router.push(u?.role === 'LISTENER' ? '/(listener)' : '/(tabs)');
          } catch (roleErr) {
            router.push('/(listener)');
          }
        } else if (data?.type === 'payout') {
          // Payout update notification — open the listener Payout / History screen
          const rawUrl = String(data?.url || '/payout-history');
          const normalizedUrl = rawUrl.replace(/^\/\(listener\)/, '');
          router.push(normalizedUrl || '/payout-history');
        } else if (data?.conversationId) {
          // Chat message notification — navigate to the chat screen
          router.push({
            pathname: '/chat',
            params: { id: data.conversationId },
          });
        } else if (data?.url) {
          router.push(data.url);
        }
      } catch (err) {
        console.error('Error handling notification tap:', err);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [router]);

  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#9333EA" />
      </View>
    );
  }

  const CustomDarkTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: '#000000',
      card: '#000000',
      border: '#000000',
    },
  };

  return (
    <ThemeProvider value={CustomDarkTheme}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade_from_bottom',
            presentation: 'card',
            gestureEnabled: true,
            contentStyle: { backgroundColor: '#000' },
          }}
        />

        {/* Global overlays — visible on every screen except active call screens */}
        {!isInCallScreen && (
          <IncomingCallPopup
            calls={incomingCalls}
            onAccept={handleAcceptCall}
            onReject={handleRejectCall}
          />
        )}

        <CallCancelledPopup
          visible={callCancelledVisible}
          message="This call has been cancelled by the caller."
          onClose={() => setCallCancelledVisible(false)}
        />

        {/* Recharge gate — user tried to answer a call without enough coins or answered simulated empty-wallet call */}
        <InsufficientBalancePopup
          visible={!!rechargeGate}
          balance={rechargeGate?.balance || 0}
          title={
            rechargeGate?.isSimulatedPromo
              ? (rechargeGate.title || 'Oops! Low Balance')
              : (rechargeGate ? `${rechargeGate.callerName} is waiting` : '')
          }
          subtitle={
            rechargeGate?.isSimulatedPromo
              ? (rechargeGate.subtitle || "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.")
              : rechargeGate
                ? `You need at least ${rechargeGate.minCoins} coins to answer this ${rechargeGate.callType === 'video' ? 'video' : 'audio'} call. Please recharge to continue.`
                : ''
          }
          buttonLabel={rechargeGate?.isSimulatedPromo ? (rechargeGate.buttonLabel || 'Recharge ₹49 Now') : 'Recharge Now'}
          offerCoins={rechargeGate?.isSimulatedPromo ? (rechargeGate.offerCoins ?? 75) : null}
          offerOriginalPrice={rechargeGate?.isSimulatedPromo ? (rechargeGate.offerOriginalPrice ?? 59) : null}
          offerPrice={rechargeGate?.isSimulatedPromo ? (rechargeGate.offerPrice ?? 49) : null}
          onBuyCoins={() => {
            const isPromo = !!rechargeGate?.isSimulatedPromo;
            const targetProductId = String(rechargeGate?.googleProductId || 'mingo_coins_75');
            const targetCoins = Number(rechargeGate?.offerCoins || 75);
            setRechargeGate(null);
            if (isPromo) {
              startDirectPurchase({
                productId: targetProductId,
                coins: targetCoins,
              });
            } else {
              router.push('/balance');
            }
          }}
          onClose={() => setRechargeGate(null)}
        />

        {/* Welcome / "I Agree" popup — shown on every login for users */}
        <WelcomePopup visible={showWelcomePopup} onAgree={handleWelcomeAgree} />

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
          onBackToHome={() => {
            closeOverlay();
            router.replace('/(tabs)');
          }}
          onTryAgain={retryPurchase}
          onClose={closeOverlay}
        />
      </View>
    </ThemeProvider>
  );
}

export default RootLayout;
