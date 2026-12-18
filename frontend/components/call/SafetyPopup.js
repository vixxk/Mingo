import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { useRef, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hp, wp } from '../../utils/responsive';

export default function SafetyPopup({ visible, onDismiss }) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(hp(50))).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;
  const squashAnim = useRef(new Animated.Value(1)).current;
  const [rendered, setRendered] = useState(visible);

  // Enter: slide up from the bottom with a soft spring
  useEffect(() => {
    if (visible) {
      setRendered(true);
      // Stop any in-flight exit animation before re-entering
      slideAnim.stopAnimation();
      overlayAnim.stopAnimation();
      squashAnim.stopAnimation();
      slideAnim.setValue(hp(50));
      squashAnim.setValue(1);
      overlayAnim.setValue(0);
      Animated.parallel([
        Animated.timing(overlayAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 40, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  // Exit: compress (squash) and retract into the bottom button
  useEffect(() => {
    if (!visible && rendered) {
      Animated.parallel([
        Animated.timing(overlayAnim, {
          toValue: 0,
          duration: 340,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: hp(45),
          duration: 340,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(squashAnim, {
          toValue: 0.05,
          duration: 340,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, rendered]);

  if (!rendered) return null;

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <Animated.View style={[styles.backdrop, { opacity: overlayAnim }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onDismiss} />
      </Animated.View>

      <Animated.View
        style={[
          styles.container,
          {
            opacity: overlayAnim,
            transform: [{ translateY: slideAnim }, { scaleY: squashAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={['#0E171F', '#091512', '#050507']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.popup, { paddingBottom: Math.max(insets.bottom + hp(2.2), hp(4)) }]}
        >
          <View style={styles.handleBar} />

          <TouchableOpacity
            style={styles.closeBtn}
            activeOpacity={0.7}
            onPress={onDismiss}
            accessibilityLabel="Close safety modal"
          >
            <Ionicons name="close" size={wp(4.8)} color="rgba(255,255,255,0.72)" />
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            <Ionicons name="shield-checkmark" size={wp(6.8)} color="#34D399" />
          </View>
          <Text style={styles.title}>Your Safety Comes First</Text>

          <View style={styles.rulesCard}>
            <View style={styles.ruleRow}>
              <Ionicons name="lock-closed-outline" size={wp(4.2)} color="#FBBF24" style={styles.ruleIcon} />
              <Text style={styles.ruleText}>
                Don't share phone numbers or personal information during calls — report anyone who asks.
              </Text>
            </View>

            <View style={styles.ruleDivider} />

            <View style={styles.ruleRow}>
              <Ionicons name="ban-outline" size={wp(4.2)} color="#FB7185" style={styles.ruleIcon} />
              <Text style={styles.conductText}>
                Sexual discussions are strictly prohibited — violators will be banned.
              </Text>
            </View>
          </View>

          <TouchableOpacity style={styles.ackBtnWrap} activeOpacity={0.85} onPress={onDismiss}>
            <LinearGradient
              colors={['#10B981', '#059669']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ackBtn}
            >
              <Text style={styles.ackBtnText}>I Understand</Text>
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1005,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  popup: {
    borderTopLeftRadius: wp(7),
    borderTopRightRadius: wp(7),
    paddingHorizontal: wp(6),
    paddingTop: hp(1.5),
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.22)',
    borderBottomWidth: 0,
  },
  handleBar: {
    width: wp(12),
    height: hp(0.48),
    borderRadius: wp(1),
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    marginBottom: hp(2),
  },
  closeBtn: {
    position: 'absolute',
    top: hp(2),
    right: wp(5.5),
    width: wp(8),
    height: wp(8),
    borderRadius: wp(4),
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  iconCircle: {
    width: wp(15),
    height: wp(15),
    borderRadius: wp(7.5),
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp(1.6),
  },
  title: {
    fontSize: wp(5.2),
    fontWeight: '900',
    color: '#fff',
    fontFamily: 'Inter_900Black',
    marginBottom: hp(1.8),
    textAlign: 'center',
  },
  rulesCard: {
    width: '100%',
    borderRadius: wp(4.2),
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.5),
    gap: hp(1.1),
    marginBottom: hp(2.4),
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: wp(2.5),
  },
  ruleIcon: {
    marginTop: hp(0.25),
    flexShrink: 0,
  },
  ruleText: {
    flex: 1,
    fontSize: wp(3.35),
    color: '#E5E7EB',
    fontFamily: 'Inter_500Medium',
    lineHeight: wp(4.8),
  },
  ruleDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  conductText: {
    flex: 1,
    fontSize: wp(3.35),
    color: '#FECDD3',
    fontFamily: 'Inter_600SemiBold',
    lineHeight: wp(4.8),
  },
  ackBtnWrap: {
    width: '100%',
    height: hp(6),
    borderRadius: wp(7),
    overflow: 'hidden',
  },
  ackBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ackBtnText: {
    color: '#FFFFFF',
    fontSize: wp(4),
    fontFamily: 'Inter_700Bold',
  },
});
