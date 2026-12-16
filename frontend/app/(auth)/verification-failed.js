import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ToastNotification from '../../components/shared/ToastNotification';
import { ms, s, vs, SCREEN_WIDTH, SCREEN_HEIGHT } from '../../utils/responsive';
import { BRAND } from '../../utils/brand';
import { authAPI } from '../../utils/api';

export default function VerificationFailedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    setToast({ visible: true, message: 'Your application was not approved.', type: 'error' });

    const loadReason = async () => {
      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const parsed = JSON.parse(userStr);
          const storedReason = (parsed?.listener?.rejectionReason || '').trim();
          if (storedReason) setRejectionReason(storedReason);
        }
      } catch {}

      try {
        const res = await authAPI.me();
        if (res?.data) {
          await AsyncStorage.setItem('user', JSON.stringify(res.data));
          const liveReason = (res.data.listener?.rejectionReason || '').trim();
          setRejectionReason(liveReason);
        }
      } catch {}
    };

    loadReason();
  }, []);

  const handleBecomeUser = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          const userId = user._id || user.id;
          if (userId) {
            await AsyncStorage.setItem(`hasDismissedRejection_${userId}`, 'true');
          }
        } catch (parseErr) {}
      }
      await AsyncStorage.setItem('hasDismissedRejection', 'true');
      await AsyncStorage.setItem('listenerStatus', 'user');
    } catch (e) {}
    router.replace('/(tabs)');
  };

  const handleRetry = async () => {
    try {
      const userStr = await AsyncStorage.getItem('user');
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          const userId = user._id || user.id;
          if (userId) {
            await AsyncStorage.setItem(`hasDismissedRejection_${userId}`, 'true');
          }
        } catch (parseErr) {}
      }
      await AsyncStorage.setItem('hasDismissedRejection', 'true');
    } catch (e) {}
    router.replace('/(profile)/listener');
  };

  const handleSupportEmailPress = () => {
    Linking.openURL(`mailto:${BRAND.supportEmail}`).catch(err => {
      // TukTuk: Linking.openURL('mailto:support@tuktuk.com')
      console.log('Failed to open mail link:', err);
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Decorative background ambient light circles matching the Role Selection screen theme */}
      <View style={styles.bgCircle1} />
      <View style={styles.bgCircle2} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + vs(60), paddingBottom: insets.bottom + vs(30) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Left-aligned Text Content from the reference image */}
        <View style={styles.textContainer}>
          <Text style={styles.heading}>Verification failed</Text>
          <Text style={styles.subtitle}>
            Your listener application could not be verified at this time. Please review your details and documents, then try again.
          </Text>
          {rejectionReason ? (
            <View style={styles.reasonCard}>
              <View style={styles.reasonHeader}>
                <Ionicons name="alert-circle-outline" size={ms(15)} color="#FCA5A5" />
                <Text style={styles.reasonLabel}>Rejection Reason</Text>
              </View>
              <Text style={styles.reasonText}>{rejectionReason}</Text>
            </View>
          ) : null}
        </View>

        {/* Custom Glowing Sad Face Vector Graphic */}
        <View style={[styles.graphicContainer, rejectionReason && styles.graphicContainerCompact]}>
          <LinearGradient
            colors={['#EC4899', '#D946EF', '#8B5CF6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sadFaceCircle}
          >
            <View style={styles.eyesRow}>
              <View style={styles.eye} />
              <View style={styles.eye} />
            </View>
            <View style={styles.sadMouth} />
          </LinearGradient>
        </View>

        {/* Try Again Button */}
        <TouchableOpacity
          style={styles.buttonContainer}
          activeOpacity={0.85}
          onPress={handleRetry}
        >
          <LinearGradient
            colors={['#8B5CF6', '#7C3AED', '#6D28D9']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Try Again</Text>
          </LinearGradient>
        </TouchableOpacity>

        {/* Become a User Button */}
        <TouchableOpacity
          style={styles.secondaryButtonContainer}
          activeOpacity={0.85}
          onPress={handleBecomeUser}
        >
          <View style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Become a User</Text>
          </View>
        </TouchableOpacity>

        {/* Contact Support Footer */}
        <Text style={styles.supportText}>
          For any queries please contact{' '}
          <Text style={styles.supportEmail} onPress={handleSupportEmailPress}>
            {BRAND.supportEmail}
            {/* TukTuk: support@tuktuk.com */}
          </Text>
        </Text>
      </ScrollView>

      <ToastNotification
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast(prev => ({ ...prev, visible: false }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  bgCircle1: {
    position: 'absolute',
    width: SCREEN_WIDTH * 0.8,
    height: SCREEN_WIDTH * 0.8,
    borderRadius: SCREEN_WIDTH * 0.4,
    backgroundColor: '#3B82F6',
    top: -SCREEN_WIDTH * 0.2,
    right: -SCREEN_WIDTH * 0.2,
    opacity: 0.12,
  },
  bgCircle2: {
    position: 'absolute',
    width: SCREEN_WIDTH * 0.7,
    height: SCREEN_WIDTH * 0.7,
    borderRadius: SCREEN_WIDTH * 0.35,
    backgroundColor: '#8B5CF6',
    bottom: -SCREEN_WIDTH * 0.15,
    left: -SCREEN_WIDTH * 0.15,
    opacity: 0.12,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: s(28),
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: SCREEN_HEIGHT * 0.88,
  },
  textContainer: {
    width: '100%',
    alignItems: 'flex-start',
    marginBottom: vs(20),
  },
  heading: {
    fontSize: ms(30, 0.3),
    color: '#fff',
    fontFamily: 'Inter_900Black',
    textAlign: 'left',
    lineHeight: ms(38),
    marginBottom: vs(12),
  },
  subtitle: {
    fontSize: ms(15, 0.3),
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    textAlign: 'left',
    lineHeight: ms(22),
  },
  reasonCard: {
    width: '100%',
    marginTop: vs(14),
    padding: s(14),
    borderRadius: ms(14),
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  reasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(6),
    marginBottom: vs(5),
  },
  reasonLabel: {
    fontSize: ms(11),
    color: '#FCA5A5',
    fontFamily: 'Inter_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  reasonText: {
    fontSize: ms(13.5, 0.3),
    color: '#FEE2E2',
    fontFamily: 'Inter_500Medium',
    lineHeight: ms(20),
  },
  graphicContainer: {
    width: SCREEN_WIDTH * 0.72,
    height: SCREEN_WIDTH * 0.72,
    borderRadius: (SCREEN_WIDTH * 0.72) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: vs(40),
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 10,
  },
  graphicContainerCompact: {
    width: SCREEN_WIDTH * 0.56,
    height: SCREEN_WIDTH * 0.56,
    borderRadius: (SCREEN_WIDTH * 0.56) / 2,
    marginVertical: vs(22),
  },
  sadFaceCircle: {
    width: '100%',
    height: '100%',
    borderRadius: (SCREEN_WIDTH * 0.72) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    paddingTop: vs(12),
  },
  eyesRow: {
    flexDirection: 'row',
    gap: s(20),
    marginBottom: vs(24),
  },
  eye: {
    width: s(16),
    height: vs(34),
    borderRadius: s(8),
    backgroundColor: '#FFF',
  },
  sadMouth: {
    width: s(54),
    height: vs(27),
    borderWidth: s(5),
    borderColor: '#FFF',
    borderBottomWidth: 0,
    borderTopLeftRadius: s(27),
    borderTopRightRadius: s(27),
    transform: [{ rotate: '180deg' }],
  },
  buttonContainer: {
    width: '100%',
    borderRadius: 30,
    overflow: 'hidden',
    marginBottom: vs(24),
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  button: {
    width: '100%',
    paddingVertical: vs(16),
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: ms(16, 0.3),
    color: '#fff',
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  secondaryButtonContainer: {
    width: '100%',
    borderRadius: 30,
    overflow: 'hidden',
    marginBottom: vs(16),
  },
  secondaryButton: {
    width: '100%',
    paddingVertical: vs(14),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#3F3F46',
    backgroundColor: 'transparent',
  },
  secondaryButtonText: {
    fontSize: ms(15, 0.3),
    color: '#A1A1AA',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  supportText: {
    fontSize: ms(13, 0.3),
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    marginTop: 'auto',
  },
  supportEmail: {
    color: '#D8B4FE',
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
});
