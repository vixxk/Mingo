import { useState, useEffect } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { wp, hp } from '../../utils/responsive';

const OFFER_ART = require('../../images/limited_offer_art.png');

const ICON_PRESET_MAP = {
  gift: { name: 'gift', color: '#34D399' },
  flash: { name: 'flash', color: '#FBBF24' },
  pricetag: { name: 'pricetag', color: '#4ADE80' },
  sparkles: { name: 'sparkles', color: '#A7F3D0' },
  ribbon: { name: 'ribbon', color: '#F472B6' },
  trophy: { name: 'trophy', color: '#F59E0B' },
};

export function buildOfferViewModel(offerData) {
  const defaultOffer = {
    subtitle: 'Limited Time Offer',
    title: 'Starter Offer',
    coins: 80,
    originalPrice: 62,
    newPrice: 62,
    iconType: 'gift_image',
    customImageUrl: '',
    ctaText: '',
  };
  const offer = { ...defaultOffer, ...(offerData || {}) };

  const subtitleText = offer.subtitle?.trim() || 'Limited Time Offer';
  const rawTitle = offer.title?.trim() || '';
  const titleText = offer.isCustomTitle
    ? (rawTitle || 'Special Offer')
    : rawTitle
      ? (rawTitle.toLowerCase().includes('off') || rawTitle.toLowerCase().includes('offer') ? rawTitle : `Flat ${rawTitle}`)
      : 'Special Offer';

  const ctaText = offer.ctaText?.trim()
    ? offer.ctaText.trim().replace(/\{coins\}/gi, String(offer.coins))
    : `Add ${offer.coins} Coins`;

  return { offer, subtitleText, titleText, ctaText };
}

export default function LimitedOfferVisual({ iconType = 'gift_image', customImageUrl = '' }) {
  const [customLoadFailed, setCustomLoadFailed] = useState(false);

  useEffect(() => {
    setCustomLoadFailed(false);
  }, [iconType, customImageUrl]);

  if (iconType === 'custom_url' && customImageUrl?.trim() && !customLoadFailed) {
    return (
      <View style={styles.wrap}>
        <Image
          source={{ uri: customImageUrl.trim() }}
          style={styles.customImage}
          resizeMode="contain"
          onError={() => setCustomLoadFailed(true)}
        />
      </View>
    );
  }

  const preset = ICON_PRESET_MAP[iconType];
  if (preset) {
    return (
      <View style={styles.wrap}>
        <LinearGradient
          colors={['rgba(34, 197, 94, 0.3)', 'rgba(20, 83, 45, 0.55)', 'rgba(5, 46, 22, 0.2)']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.iconMedallion}
        >
          <Ionicons name={preset.name} size={wp(13)} color={preset.color} />
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Image
        source={OFFER_ART}
        style={styles.artImage}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: wp(46),
    height: hp(15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  customImage: {
    width: wp(36),
    height: hp(14),
    borderRadius: wp(4),
  },
  iconMedallion: {
    width: wp(27),
    height: wp(27),
    borderRadius: wp(13.5),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(52, 211, 153, 0.55)',
    shadowColor: '#22C55E',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});

