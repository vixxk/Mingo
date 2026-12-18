import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { wp, hp } from '../../utils/responsive';

export default function SafetyNoticeBanner({
  visible = true,
  onDismiss,
  variant = 'chat',
  topOffset,
}) {
  if (!visible) return null;

  const isCall = variant === 'call';

  return (
    <View
      style={[
        isCall
          ? [styles.callOuter, topOffset !== undefined ? { top: topOffset } : null]
          : styles.chatOuter,
      ]}
      pointerEvents="box-none"
    >
      <LinearGradient
        colors={isCall ? ['#141221F0', '#110E1AF0', '#1A0B14F2'] : ['#181322', '#13101B', '#1C0C15']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.card, isCall && styles.cardCall]}
      >
        <View style={[styles.headerRow, isCall && styles.headerRowCall]}>
          <View style={styles.headerLeft}>
            <View style={[styles.shieldBadge, isCall && styles.shieldBadgeCall]}>
              <Ionicons
                name="shield-checkmark"
                size={isCall ? wp(3.3) : wp(3.7)}
                color="#34D399"
              />
            </View>
            <Text style={[styles.headerTitle, isCall && styles.headerTitleCall]}>
              Safety Reminder
            </Text>
          </View>

          {typeof onDismiss === 'function' && (
            <TouchableOpacity
              onPress={onDismiss}
              activeOpacity={0.7}
              hitSlop={{ top: wp(2.5), bottom: wp(2.5), left: wp(2.5), right: wp(2.5) }}
              style={[styles.closeBtn, isCall && styles.closeBtnCall]}
              accessibilityLabel="Dismiss safety reminder"
            >
              <Ionicons
                name="close"
                size={isCall ? wp(3.4) : wp(3.8)}
                color="rgba(255,255,255,0.72)"
              />
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.rulesList, isCall && styles.rulesListCall]}>
          <View style={styles.ruleRow}>
            <Ionicons
              name="lock-closed-outline"
              size={isCall ? wp(3.2) : wp(3.5)}
              color="#FBBF24"
              style={styles.ruleIcon}
            />
            <Text style={[styles.ruleText, isCall && styles.ruleTextCall]}>
              Please do not share your phone number or other personal contact details.
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.ruleRow}>
            <Ionicons
              name="ban-outline"
              size={isCall ? wp(3.2) : wp(3.5)}
              color="#FB7185"
              style={styles.ruleIcon}
            />
            <Text style={[styles.prohibitText, isCall && styles.prohibitTextCall]}>
              Sexual discussions are strictly prohibited — violators will be banned.
            </Text>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  chatOuter: {
    width: '100%',
    marginBottom: hp(1.5),
  },
  callOuter: {
    position: 'absolute',
    top: hp(1.5),
    left: wp(3.5),
    right: wp(3.5),
    zIndex: 995,
    elevation: 20,
  },
  card: {
    borderRadius: wp(4),
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1.25),
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.28)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: hp(0.5) },
    shadowOpacity: 0.38,
    shadowRadius: wp(3),
    elevation: 6,
  },
  cardCall: {
    borderRadius: wp(3.8),
    paddingHorizontal: wp(3.2),
    paddingVertical: hp(0.95),
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp(0.85),
  },
  headerRowCall: {
    marginBottom: hp(0.55),
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
  },
  shieldBadge: {
    width: wp(6.2),
    height: wp(6.2),
    borderRadius: wp(3.1),
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldBadgeCall: {
    width: wp(5.4),
    height: wp(5.4),
    borderRadius: wp(2.7),
  },
  headerTitle: {
    fontSize: wp(3.35),
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.2,
  },
  headerTitleCall: {
    fontSize: wp(3.15),
  },
  closeBtn: {
    width: wp(6.6),
    height: wp(6.6),
    borderRadius: wp(3.3),
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnCall: {
    width: wp(6),
    height: wp(6),
    borderRadius: wp(3),
  },
  rulesList: {
    gap: hp(0.65),
  },
  rulesListCall: {
    gap: hp(0.45),
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: wp(2),
  },
  ruleIcon: {
    marginTop: hp(0.2),
    flexShrink: 0,
  },
  ruleText: {
    flex: 1,
    fontSize: wp(3.05),
    color: '#E5E7EB',
    fontFamily: 'Inter_500Medium',
    lineHeight: wp(4.3),
  },
  ruleTextCall: {
    fontSize: wp(2.85),
    lineHeight: wp(3.9),
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  prohibitText: {
    flex: 1,
    fontSize: wp(3.05),
    color: '#FECDD3',
    fontFamily: 'Inter_600SemiBold',
    lineHeight: wp(4.3),
  },
  prohibitTextCall: {
    fontSize: wp(2.85),
    lineHeight: wp(3.9),
  },
});

