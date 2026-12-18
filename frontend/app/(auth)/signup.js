import { useState, useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  Image, 
  ScrollView, 
  KeyboardAvoidingView, 
  Platform,
  ActivityIndicator,
  Animated,
  Alert,
  Modal,
  Linking,
  BackHandler,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ms, s, vs, hp, wp, SCREEN_HEIGHT, SCREEN_WIDTH, isSmallPhone } from '../../utils/responsive';
import { authAPI, clearLocalAuthSession } from '../../utils/api';
import { socketService } from '../../utils/socket';
import { BRAND } from '../../utils/brand';

export default function SignupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobYear, setDobYear] = useState('');
  const signupMonthRef = useRef(null);
  const signupYearRef = useRef(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
  const [userName, setUserName] = useState('');
  const [countdown, setCountdown] = useState(60);
  const lastBackPressRef = useRef(0);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();

    // Restore pending OTP session if active (e.g. returning to app or after activity resume)
    const restorePendingOtp = async () => {
      try {
        const saved = await AsyncStorage.getItem('pending_signup_otp_step');
        if (saved) {
          const data = JSON.parse(saved);
          const elapsed = Date.now() - (data.timestamp || 0);
          if (elapsed < 300000 && data.phone) {
            if (data.name) setName(data.name);
            if (data.username) setUsername(data.username);
            if (data.dobDay) setDobDay(data.dobDay);
            if (data.dobMonth) setDobMonth(data.dobMonth);
            if (data.dobYear) setDobYear(data.dobYear);
            setPhone(data.phone);
            setShowOtpStep(true);
            const remaining = Math.max(0, 60 - Math.floor(elapsed / 1000));
            setCountdown(remaining);
          } else {
            await AsyncStorage.removeItem('pending_signup_otp_step');
          }
        }
      } catch (e) {}
    };
    restorePendingOtp();
  }, []);

  useEffect(() => {
    let interval;
    if (showOtpStep && countdown > 0) {
      interval = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [showOtpStep, countdown]);

  // Intercept Android hardware back press when on OTP step
  // Truecaller popup dismissals and notification swipes fire back press events.
  // Require double back-press to intentionally exit OTP step, preventing accidental dismissal.
  useEffect(() => {
    const onBackPress = () => {
      if (showOtpStep) {
        const now = Date.now();
        if (now - lastBackPressRef.current < 2000) {
          setShowOtpStep(false);
          setOtp('');
          setCountdown(60);
          AsyncStorage.removeItem('pending_signup_otp_step').catch(() => {});
          return true;
        }
        lastBackPressRef.current = now;
        return true; // Absorb single back press (e.g. from Truecaller overlay/notification closing)
      }
      return false; // Standard navigation
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [showOtpStep]);

  // Auto-fill OTP from clipboard when returning to app (e.g. copied from Truecaller or SMS notification)
  useEffect(() => {
    const handleAppStateChange = async (nextAppState) => {
      if (nextAppState === 'active' && showOtpStep) {
        try {
          const hasString = await Clipboard.hasStringAsync();
          if (hasString) {
            const clipText = await Clipboard.getStringAsync();
            if (clipText) {
              const match = clipText.trim().match(/\b\d{6}\b/);
              if (match && match[0]) {
                setOtp((currentOtp) => {
                  if (!currentOtp || currentOtp.length < 6) {
                    clearFieldError('otp');
                    return match[0];
                  }
                  return currentOtp;
                });
              }
            }
          }
        } catch (e) {
          // Clipboard read error ignored
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [showOtpStep]);

  const handleDayChangeSignup = (text) => {
    clearFieldError('dob');
    const cleaned = text.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setDobDay('');
      return;
    }
    let num = parseInt(cleaned, 10);
    if (num > 31) num = 31;

    let val = String(num);
    if (cleaned.length === 1 && num > 3) {
      val = `0${num}`;
      setDobDay(val);
      signupMonthRef.current?.focus();
      return;
    }
    setDobDay(val);
    if (cleaned.length === 2) {
      signupMonthRef.current?.focus();
    }
  };

  const handleDayBlurSignup = () => {
    if (!dobDay) return;
    let num = parseInt(dobDay, 10);
    if (isNaN(num) || num < 1) num = 1;
    if (num > 31) num = 31;
    if (dobMonth) {
      const m = parseInt(dobMonth, 10);
      const y = parseInt(dobYear, 10) || 2000;
      const maxDays = new Date(y, m, 0).getDate();
      if (num > maxDays) num = maxDays;
    }
    setDobDay(String(num).padStart(2, '0'));
  };

  const handleMonthChangeSignup = (text) => {
    clearFieldError('dob');
    const cleaned = text.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setDobMonth('');
      return;
    }
    let num = parseInt(cleaned, 10);
    if (num > 12) num = 12;

    let val = String(num);
    if (cleaned.length === 1 && num > 1) {
      val = `0${num}`;
      setDobMonth(val);
      signupYearRef.current?.focus();
      return;
    }
    setDobMonth(val);
    if (cleaned.length === 2) {
      signupYearRef.current?.focus();
    }
  };

  const handleMonthBlurSignup = () => {
    if (!dobMonth) return;
    let num = parseInt(dobMonth, 10);
    if (isNaN(num) || num < 1) num = 1;
    if (num > 12) num = 12;
    setDobMonth(String(num).padStart(2, '0'));

    if (dobDay) {
      const d = parseInt(dobDay, 10);
      const y = parseInt(dobYear, 10) || 2000;
      const maxDays = new Date(y, num, 0).getDate();
      if (d > maxDays) {
        setDobDay(String(maxDays).padStart(2, '0'));
      }
    }
  };

  const handleYearChangeSignup = (text) => {
    clearFieldError('dob');
    const cleaned = text.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setDobYear('');
      return;
    }
    const currentYear = new Date().getFullYear();
    let num = parseInt(cleaned, 10);
    if (cleaned.length === 4 && num > currentYear) {
      setDobYear(String(currentYear));
      return;
    }
    setDobYear(cleaned);
  };

  const handleYearBlurSignup = () => {
    if (!dobYear) return;
    const currentYear = new Date().getFullYear();
    let num = parseInt(dobYear, 10);
    if (isNaN(num)) return;
    if (num > currentYear) num = currentYear;
    if (num < 1900 && String(num).length === 4) num = 1900;
    setDobYear(String(num));

    if (dobDay && dobMonth) {
      const d = parseInt(dobDay, 10);
      const m = parseInt(dobMonth, 10);
      const maxDays = new Date(num, m, 0).getDate();
      if (d > maxDays) {
        setDobDay(String(maxDays).padStart(2, '0'));
      }
    }
  };

  const getFormattedDob = () => {
    if (!dobDay || !dobMonth || !dobYear) return null;
    const d = parseInt(dobDay.trim(), 10);
    const m = parseInt(dobMonth.trim(), 10);
    const y = parseInt(dobYear.trim(), 10);
    if (isNaN(d) || isNaN(m) || isNaN(y)) return null;
    if (d < 1 || d > 31 || m < 1 || m > 12 || y < 1900 || y > new Date().getFullYear()) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  const calculateAgeFromDob = (dobStr) => {
    if (!dobStr) return null;
    const birthDate = new Date(dobStr);
    if (isNaN(birthDate.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  // Validation
  const validateForm = (isOtpVerification = false) => {
    const newErrors = {};
    
    if (!name.trim()) {
      newErrors.name = 'Name is required';
    } else if (name.trim().length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    }

    if (!username.trim()) {
      newErrors.username = 'Username is required';
    } else if (username.trim().length < 3) {
      newErrors.username = 'Username must be at least 3 characters';
    } else if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
      newErrors.username = 'Only letters, numbers, and underscores';
    }

    if (!phone.trim()) {
      newErrors.phone = 'Phone number is required';
    } else if (phone.trim().length < 10) {
      newErrors.phone = 'Please enter a valid phone number';
    }

    const formattedDob = getFormattedDob();
    if (!formattedDob) {
      newErrors.dob = 'Valid Date of Birth (DD/MM/YYYY) is required';
    } else {
      const age = calculateAgeFromDob(formattedDob);
      if (age === null || age < 18) {
        newErrors.dob = `You must be at least 18 years old to join ${BRAND.name}`;
        // TukTuk: newErrors.dob = 'You must be at least 18 years old to join TukTuk';
      }
    }

    if (isOtpVerification) {
      if (!otp.trim()) {
        newErrors.otp = 'OTP is required';
      } else if (otp.trim().length !== 6) {
        newErrors.otp = 'OTP must be 6 digits';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  
  const handleSendOtp = async () => {
    if (!validateForm(false)) return;

    setIsLoading(true);
    setErrors({});

    try {
      await authAPI.sendOtp(phone.trim());
      setShowOtpStep(true);
      setCountdown(60);
      setShowSuccessPopup(true);
      try {
        await AsyncStorage.setItem('pending_signup_otp_step', JSON.stringify({
          name: name.trim(),
          username: username.trim(),
          phone: phone.trim(),
          dobDay,
          dobMonth,
          dobYear,
          timestamp: Date.now()
        }));
      } catch (e) {}
      setTimeout(() => setShowSuccessPopup(false), 3000);
    } catch (error) {
      if (error.status === 409) {
        setErrors({ general: 'Username or phone already exists' });
      } else {
        setErrors({ general: error.message || 'Failed to send OTP. Please try again.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  
  const handleSignup = async () => {
    if (!validateForm(true)) return;

    setIsLoading(true);
    setErrors({});

    try {
      const gender = await AsyncStorage.getItem('userGender') || 'Male';
      const language = await AsyncStorage.getItem('userLanguage') || 'Hindi';
      const avatarIndex = await AsyncStorage.getItem('userAvatarIndex') || '0';
      const dob = getFormattedDob();

      const result = await authAPI.signup({
        name: name.trim(),
        username: username.trim().toLowerCase(),
        phone: phone.trim(),
        otp: otp.trim(),
        gender,
        dob,
        language,
        avatarIndex: parseInt(avatarIndex, 10),
      });
      
      
      await clearLocalAuthSession({ preserveOnboardingPrefs: true });
      await AsyncStorage.setItem('token', result.data.token);
      await AsyncStorage.setItem('userToken', result.data.token);
      await AsyncStorage.setItem('user', JSON.stringify(result.data.user));
      await AsyncStorage.setItem('userGender', gender);
      await AsyncStorage.setItem('userLanguage', language);
      await AsyncStorage.setItem('userAvatarIndex', String(parseInt(avatarIndex, 10) || 0));
      await AsyncStorage.removeItem('listenerStatus');
      await AsyncStorage.setItem('showLoginOffers', 'true');
      await AsyncStorage.setItem('pendingEmptyWalletSimOnLogin', 'true');
      await AsyncStorage.removeItem('pending_signup_otp_step').catch(() => {});
      socketService.triggerLocalEvent('auth_session_changed');
      
      setUserName(result.data.user.name);
      setShowWelcomePopup(true);
    } catch (error) {
      if (error.status === 409) {
        setErrors({ general: 'Username or phone already exists' });
      } else if (error.errors) {
        
        const backendErrors = {};
        error.errors.forEach((err) => {
          backendErrors[err.path || 'general'] = err.msg;
        });
        setErrors(backendErrors);
      } else {
        setErrors({ general: error.message || 'Something went wrong. Please try again.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Success Sent OTP Popup */}
      <Modal visible={showSuccessPopup} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={['#10B981', 'rgba(16, 185, 129, 0.1)']}
            style={styles.modalBorder}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.modalContent}>
              <View style={[styles.modalIconOuter, { borderColor: 'rgba(16, 185, 129, 0.2)' }]}>
                <LinearGradient
                  colors={['#10B981', '#059669']}
                  style={styles.modalIconGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="paper-plane" size={26} color="#fff" />
                </LinearGradient>
              </View>
              <Text style={styles.modalTitle}>OTP Sent!</Text>
              <Text style={styles.modalText}>Please check your messages for the verification code.</Text>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Welcome Popup */}
      <Modal visible={showWelcomePopup} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <LinearGradient
            colors={['#8B5CF6', '#EC4899', '#3B82F6']}
            style={styles.modalBorder}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.modalContent}>
              <View style={[styles.modalIconOuter, { borderColor: 'rgba(236, 72, 153, 0.2)' }]}>
                <LinearGradient
                  colors={['#EC4899', '#F59E0B']}
                  style={styles.modalIconGradientWelcome}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Text style={{ fontSize: 28 }}>🎉</Text>
                </LinearGradient>
              </View>
              <Text style={styles.modalTitle}>Account Created!</Text>
              <Text style={styles.modalText}>Welcome to {BRAND.name}, {userName}!</Text>
              {/* TukTuk: <Text style={styles.modalText}>Welcome to TukTuk, {userName}!</Text> */}
              <TouchableOpacity 
                activeOpacity={0.8}
                onPress={async () => {
                  setShowWelcomePopup(false);
                  
                  const userStr = await AsyncStorage.getItem('user');
                  let role = 'USER';
                  if (userStr) {
                    try {
                      const user = JSON.parse(userStr);
                      if (user.role) role = user.role;
                    } catch(e) {}
                  }
                  
                  if (role === 'ADMIN') {
                    router.replace('/(admin)');
                  } else if (role === 'LISTENER') {
                    router.replace('/(listener)');
                  } else {
                    router.replace('/(auth)/role-selection');
                  }
                }}
                style={{ width: '100%', marginTop: vs(20) }}
              >
                <LinearGradient
                  colors={['#3B82F6', '#EC4899', '#F59E0B']}
                  style={styles.modalButton}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Text style={styles.modalButtonText}>Let's Go</Text>
                  <Ionicons name="arrow-forward" size={16} color="#fff" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </Modal>
      
      {/* Top Header Back Button */}
      <TouchableOpacity 
        style={[styles.backButton, { top: insets.top + 10 }]} 
        onPress={async () => {
          if (showOtpStep) {
            setShowOtpStep(false);
            setOtp('');
            setCountdown(60);
            try {
              await AsyncStorage.removeItem('pending_signup_otp_step');
            } catch (e) {}
          } else {
            router.back();
          }
        }}
        activeOpacity={0.7}
      >
        <Ionicons name="chevron-back" size={24} color="#fff" />
      </TouchableOpacity>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView 
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled"
        >
          {}
          <View style={styles.topSection}>
            <Image 
              source={require('../../images/people on map.png')} 
              style={styles.mapImage}
              resizeMode="cover"
            />
            {}
            <View style={[styles.floatingAvatar, { top: '15%', left: '15%' }]}>
              <Image source={require('../../images/user_shruti.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
            <View style={[styles.floatingAvatar, { top: '35%', left: '40%' }]}>
              <Image source={require('../../images/user_riya.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
            <View style={[styles.floatingAvatar, { top: '15%', left: '80%' }]}>
              <Image source={require('../../images/user_priyanka.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
            <View style={[styles.floatingAvatar, { top: '45%', left: '5%' }]}>
              <Image source={require('../../images/user_ananya.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
            <View style={[styles.floatingAvatar, { top: '50%', left: '65%' }]}>
              <Image source={require('../../images/user_priya.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
            <View style={[styles.floatingAvatar, { top: '75%', left: '30%' }]}>
              <Image source={require('../../images/user_neha.png')} style={styles.avatarImage} />
              <View style={styles.onlineDot} />
            </View>
          </View>

          {}
          <View style={styles.bottomCard}>
            <Animated.View 
              style={[
                styles.cardContent,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              {}
              <View style={styles.tabRow}>
                <TouchableOpacity 
                  onPress={() => router.replace('/login')}
                  activeOpacity={0.7}
                >
                  <Text style={styles.inactiveTabText}>Login</Text>
                </TouchableOpacity>
                <Text style={styles.tabSeparator}> / </Text>
                <View style={styles.activeTab}>
                  <Text style={styles.activeTabText}>Sign Up</Text>
                </View>
              </View>

              <Text style={styles.header}>Create Account</Text>
              <Text style={styles.description}>
                Join {BRAND.name} and connect with listeners anytime, anywhere.
                {/* TukTuk: Join TukTuk and connect with listeners anytime, anywhere. */}
              </Text>

              {}
              {errors.general && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={16} color="#EF4444" />
                  <Text style={styles.errorBannerText}>{errors.general}</Text>
                </View>
              )}

              {}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Full Name</Text>
                <View style={[styles.inputWrapper, errors.name && styles.inputError]}>
                  <Ionicons name="person-outline" size={18} color="#6B7280" style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input}
                    placeholder="John Doe"
                    placeholderTextColor="#4b5563"
                    autoCapitalize="words"
                    value={name}
                    onChangeText={(text) => { setName(text); clearFieldError('name'); }}
                    editable={!isLoading}
                  />
                </View>
                {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
              </View>

              {}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Username</Text>
                <View style={[styles.inputWrapper, errors.username && styles.inputError]}>
                  <Ionicons name="at-outline" size={18} color="#6B7280" style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input}
                    placeholder="johndoe_123"
                    placeholderTextColor="#4b5563"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={username}
                    onChangeText={(text) => { setUsername(text); clearFieldError('username'); }}
                    editable={!isLoading}
                  />
                </View>
                {errors.username && <Text style={styles.errorText}>{errors.username}</Text>}
              </View>

              {}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Phone Number</Text>
                <View style={[
                  styles.inputWrapper,
                  errors.phone && styles.inputError,
                  showOtpStep && { opacity: 0.5 }
                ]}>
                  <Ionicons name="call-outline" size={18} color="#6B7280" style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input}
                    placeholder="9876543210"
                    placeholderTextColor="#4b5563"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={(text) => { setPhone(text); clearFieldError('phone'); }}
                    editable={!isLoading && !showOtpStep}
                  />
                </View>
                {errors.phone && <Text style={styles.errorText}>{errors.phone}</Text>}
              </View>

              {/* Date of Birth Input Field */}
              <View style={styles.inputGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: hp(1) }}>
                  <Text style={styles.inputLabel}>Date of Birth</Text>
                  <View style={styles.badge18}>
                    <Text style={styles.badge18Text}>🔞 Strictly 18+</Text>
                  </View>
                </View>
                <View style={styles.dobRow}>
                  <View style={[styles.dobInputWrapper, errors.dob && styles.inputError]}>
                    <TextInput 
                      style={styles.dobInput}
                      placeholder="DD"
                      placeholderTextColor="#4b5563"
                      keyboardType="number-pad"
                      maxLength={2}
                      value={dobDay}
                      onChangeText={handleDayChangeSignup}
                      onBlur={handleDayBlurSignup}
                      editable={!isLoading && !showOtpStep}
                    />
                  </View>
                  <View style={[styles.dobInputWrapper, errors.dob && styles.inputError]}>
                    <TextInput 
                      ref={signupMonthRef}
                      style={styles.dobInput}
                      placeholder="MM"
                      placeholderTextColor="#4b5563"
                      keyboardType="number-pad"
                      maxLength={2}
                      value={dobMonth}
                      onChangeText={handleMonthChangeSignup}
                      onBlur={handleMonthBlurSignup}
                      editable={!isLoading && !showOtpStep}
                    />
                  </View>
                  <View style={[styles.dobInputWrapperFlex, errors.dob && styles.inputError]}>
                    <TextInput 
                      ref={signupYearRef}
                      style={styles.dobInput}
                      placeholder="YYYY"
                      placeholderTextColor="#4b5563"
                      keyboardType="number-pad"
                      maxLength={4}
                      value={dobYear}
                      onChangeText={handleYearChangeSignup}
                      onBlur={handleYearBlurSignup}
                      editable={!isLoading && !showOtpStep}
                    />
                  </View>
                </View>
                {errors.dob && <Text style={styles.errorText}>{errors.dob}</Text>}
              </View>

              {}
              {showOtpStep && (
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Verification Code (OTP)</Text>
                  <View style={[styles.inputWrapper, errors.otp && styles.inputError]}>
                    <Ionicons name="keypad-outline" size={18} color="#6B7280" style={styles.inputIcon} />
                    <TextInput 
                      style={styles.input}
                      placeholder="123456"
                      placeholderTextColor="#4b5563"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={otp}
                      onChangeText={(text) => { setOtp(text); clearFieldError('otp'); }}
                      editable={!isLoading}
                    />
                  </View>
                  {errors.otp && <Text style={styles.errorText}>{errors.otp}</Text>}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 4 }}>
                    <TouchableOpacity 
                      onPress={countdown === 0 ? handleSendOtp : null} 
                      disabled={countdown > 0 || isLoading}
                    >
                      <Text style={{ color: countdown > 0 ? '#6B7280' : '#3B82F6', fontSize: ms(12) }}>
                        {countdown > 0 ? `Resend OTP in ${countdown}s` : 'Resend OTP'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                      onPress={async () => { 
                        setShowOtpStep(false); 
                        setOtp(''); 
                        setCountdown(60); 
                        try {
                          await AsyncStorage.removeItem('pending_signup_otp_step');
                        } catch (e) {}
                      }} 
                    >
                      <Text style={{ color: '#3B82F6', fontSize: ms(12) }}>Change phone number</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}


              {}
              <TouchableOpacity 
                style={[styles.signupButtonContainer, isLoading && { opacity: 0.7 }]}
                activeOpacity={0.8}
                onPress={showOtpStep ? handleSignup : handleSendOtp}
                disabled={isLoading}
              >
                <LinearGradient
                  colors={['#3B82F6', '#EC4899', '#F59E0B']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.signupButton}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.signupButtonText}>
                      {showOtpStep ? 'Verify & Create Account' : 'Send Verification Code'}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {}
              <View style={styles.loginContainer}>
                <Text style={styles.loginText}>Already have an account? </Text>
                <TouchableOpacity onPress={() => router.replace('/login')}>
                  <Text style={styles.loginLink}>Login</Text>
                </TouchableOpacity>
              </View>


              {}
              <View style={styles.footer}>
                <Text style={styles.footerText}>By clicking, I Accept the </Text>
                <TouchableOpacity activeOpacity={0.7} onPress={() => Linking.openURL(BRAND.termsUrl)}><Text style={styles.footerLink}>Terms & Conditions</Text></TouchableOpacity>
                <Text style={styles.footerText}>, </Text>
                <TouchableOpacity activeOpacity={0.7} onPress={() => Linking.openURL(BRAND.privacyUrl)}><Text style={styles.footerLink}>Privacy Policy</Text></TouchableOpacity>
                <Text style={styles.footerText}> & </Text>
                <TouchableOpacity activeOpacity={0.7} onPress={() => Linking.openURL(BRAND.guidelinesUrl)}><Text style={styles.footerLink}>Community Guidelines</Text></TouchableOpacity>
                {/* TukTuk guidelines: Linking.openURL('https://www.tuktuk.com/community-guidelines') */}
              </View>

            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollContent: {
    flexGrow: 1,
  },
  topSection: {
    height: hp(30),
    width: '100%',
  },
  mapImage: {
    width: '100%',
    height: '100%',
    opacity: 0.8,
  },
  floatingAvatar: {
    position: 'absolute',
    width: s(50),
    height: s(50),
    borderRadius: s(25),
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: s(25),
  },
  onlineDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#84CC16',
    borderWidth: 2,
    borderColor: '#000',
  },
  bottomCard: {
    flex: 1,
    backgroundColor: '#000',
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
    marginTop: -hp(4), 
    zIndex: 10,
  },
  cardContent: {
    paddingHorizontal: wp(7),
    paddingTop: hp(4),
    paddingBottom: hp(4),
  },
  backButton: {
    position: 'absolute',
    left: 20,
    zIndex: 100,
    backgroundColor: 'rgba(0,0,0,0.4)',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: vs(10),
  },
  activeTab: {},
  activeTabText: {
    fontSize: ms(13),
    fontWeight: '600',
    color: '#D8B4FE',
    fontFamily: 'Inter_500Medium',
  },
  tabSeparator: {
    fontSize: ms(13),
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
  },
  inactiveTabText: {
    fontSize: ms(13),
    fontWeight: '600',
    color: '#6B7280',
    fontFamily: 'Inter_500Medium',
  },
  header: {
    fontSize: ms(32, 0.3),
    fontWeight: '900',
    color: '#fff',
    marginBottom: hp(1),
    fontFamily: 'Inter_900Black',
    lineHeight: ms(38),
  },
  description: {
    fontSize: ms(13),
    color: '#9CA3AF',
    lineHeight: ms(18),
    marginBottom: hp(2),
    fontFamily: 'Inter_400Regular',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 12,
    padding: 12,
    marginBottom: vs(12),
    gap: 8,
  },
  errorBannerText: {
    color: '#EF4444',
    fontSize: ms(13),
    fontFamily: 'Inter_500Medium',
    flex: 1,
  },
  inputGroup: {
    marginBottom: vs(12),
  },
  inputLabel: {
    fontSize: ms(14),
    color: '#fff',
    fontWeight: '700',
    marginBottom: hp(1),
    marginLeft: wp(1),
    fontFamily: 'Inter_700Bold',
  },
  inputWrapper: {
    backgroundColor: '#000',
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#1F2937',
    minHeight: vs(48),
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  badge18: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badge18Text: {
    color: '#EF4444',
    fontSize: ms(11),
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  dobRow: {
    flexDirection: 'row',
    gap: s(10),
  },
  dobInputWrapper: {
    flex: 1,
    backgroundColor: '#000',
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#1F2937',
    minHeight: vs(48),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dobInputWrapperFlex: {
    flex: 1.4,
    backgroundColor: '#000',
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#1F2937',
    minHeight: vs(48),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dobInput: {
    color: '#fff',
    fontSize: ms(15),
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    width: '100%',
  },
  inputError: {
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    color: '#fff',
    fontSize: ms(15),
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  errorText: {
    color: '#EF4444',
    fontSize: ms(11),
    fontFamily: 'Inter_400Regular',
    marginTop: 4,
    marginLeft: 20,
  },
  roleContainer: {
    flexDirection: 'row',
    gap: s(10),
  },
  roleOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#000',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#1F2937',
    paddingVertical: vs(14),
    paddingHorizontal: s(10),
  },
  roleOptionActive: {
    borderColor: '#7C3AED',
    backgroundColor: 'rgba(124, 58, 237, 0.08)',
  },
  roleText: {
    color: '#6B7280',
    fontSize: ms(12),
    fontFamily: 'Inter_500Medium',
  },
  roleTextActive: {
    color: '#D8B4FE',
  },
  signupButtonContainer: {
    width: '100%',
    height: hp(7),
    borderRadius: 30,
    overflow: 'hidden',
    marginTop: hp(2),
  },
  signupButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signupButtonText: {
    color: '#fff',
    fontSize: ms(18),
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: hp(2),
    marginBottom: hp(2),
  },
  loginText: {
    color: '#fff',
    fontSize: ms(14),
    fontFamily: 'Inter_400Regular',
  },
  loginLink: {
    color: '#3B82F6',
    fontSize: ms(14),
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  socialContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: vs(15),
    gap: s(15),
  },
  socialIcon: {
    width: s(60),
    height: s(60),
    borderRadius: 18,
    backgroundColor: '#0a0a0a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  socialImg: {
    width: 24,
    height: 24,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: hp(2),
    paddingBottom: hp(4),
  },
  footerText: {
    fontSize: ms(10),
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
  },
  footerLink: {
    fontSize: ms(10),
    color: '#3B82F6',
    fontFamily: 'Inter_400Regular',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: s(20),
  },
  modalBorder: {
    borderRadius: 24,
    padding: 1.5,
    width: '100%',
  },
  modalContent: {
    backgroundColor: '#0F0E11',
    borderRadius: 22.5,
    padding: s(24),
    width: '100%',
    alignItems: 'center',
  },
  modalIconOuter: {
    width: s(72),
    height: s(72),
    borderRadius: s(36),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: vs(16),
  },
  modalIconGradient: {
    width: s(60),
    height: s(60),
    borderRadius: s(30),
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalIconGradientWelcome: {
    width: s(60),
    height: s(60),
    borderRadius: s(30),
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: ms(20),
    color: '#fff',
    fontFamily: 'Inter_800ExtraBold',
    marginBottom: vs(8),
    textAlign: 'center',
  },
  modalText: {
    fontSize: ms(13),
    color: '#9CA3AF',
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    lineHeight: ms(18),
  },
  modalButton: {
    flexDirection: 'row',
    width: '100%',
    paddingVertical: vs(14),
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(8),
  },
  modalButtonText: {
    color: '#fff',
    fontSize: ms(15),
    fontFamily: 'Inter_700Bold',
  },
});
