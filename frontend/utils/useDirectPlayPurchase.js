import { useState, useRef, useCallback } from 'react';
import { Platform, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { walletAPI } from './api';
import { iapService } from './iap';
import { BRAND } from './brand';

const INITIAL_OVERLAY_STATE = {
  visible: false,
  state: 'processing',
  coins: 0,
  newBalance: null,
  errorMessage: '',
};

/**
 * Directly initiates a Google Play billing purchase without navigating to /balance,
 * displaying progress/pending/success/failed states via PaymentStateOverlay.
 */
export function useDirectPlayPurchase() {
  const [paymentOverlay, setPaymentOverlay] = useState(INITIAL_OVERLAY_STATE);
  const [purchasing, setPurchasing] = useState(false);
  const purchasingRef = useRef(false);
  const lastArgsRef = useRef(null);

  const closeOverlay = useCallback(() => {
    setPaymentOverlay((prev) => ({ ...prev, visible: false }));
  }, []);

  const startDirectPurchase = useCallback(async ({
    productId,
    coins = 0,
    offerToken = null,
    obfuscatedAccountId = null,
    onSuccess,
  }) => {
    if (!productId || purchasingRef.current) return;

    const parsedCoins = Number(coins) || 0;
    lastArgsRef.current = { productId, coins: parsedCoins, offerToken, obfuscatedAccountId, onSuccess };
    purchasingRef.current = true;
    setPurchasing(true);

    let previousBalance = 0;
    setPaymentOverlay({
      visible: true,
      state: 'processing',
      coins: parsedCoins,
      newBalance: null,
      errorMessage: '',
    });

    try {
      let resolvedAccountId = obfuscatedAccountId || null;
      try {
        const balBefore = await walletAPI.getBalance();
        if (typeof balBefore?.data?.coins === 'number') {
          previousBalance = balBefore.data.coins;
        }
        if (!resolvedAccountId && balBefore?.data?.obfuscatedAccountId) {
          resolvedAccountId = balBefore.data.obfuscatedAccountId;
        }
      } catch (balErr) {
        // Proceed with cached / null values if pre-check fails
      }

      setPaymentOverlay({
        visible: true,
        state: 'processing',
        coins: parsedCoins,
        newBalance: previousBalance + parsedCoins,
        errorMessage: '',
      });

      let resolvedOfferToken = offerToken || null;
      if (!resolvedOfferToken && Platform.OS === 'android' && iapService.isSupportedRuntime()) {
        try {
          const playProducts = await iapService.fetchPlayProducts([productId]);
          const playItem = playProducts.get(productId);
          if (playItem?.offerToken) {
            resolvedOfferToken = playItem.offerToken;
          }
        } catch (fetchErr) {
          console.log('[DirectPlayPurchase] fetchPlayProducts warning:', fetchErr?.message);
        }
      }

      const result = await iapService.buyCoinProduct({
        productId,
        obfuscatedAccountId: resolvedAccountId,
        offerToken: resolvedOfferToken,
      });

      if (result?.status === 'cancelled') {
        setPaymentOverlay((prev) => ({ ...prev, visible: false }));
        return;
      }

      if (result?.status === 'pending') {
        setPaymentOverlay({
          visible: true,
          state: 'pending',
          coins: parsedCoins,
          newBalance: previousBalance,
          errorMessage: 'Your payment is pending confirmation from Google Play. Coins will be added once confirmed.',
        });
        return;
      }

      let updatedBalance = previousBalance + (Number(result?.coins) || parsedCoins);
      try {
        const balAfter = await walletAPI.getBalance();
        if (typeof balAfter?.data?.coins === 'number') {
          updatedBalance = balAfter.data.coins;
        }
      } catch (refreshErr) {
        // Fall back to computed balance
      }

      try {
        const userStr = await AsyncStorage.getItem('user');
        if (userStr) {
          const u = JSON.parse(userStr);
          u.coins = updatedBalance;
          await AsyncStorage.setItem('user', JSON.stringify(u));
        }
      } catch (storageErr) {
        // Ignore storage sync failure
      }

      DeviceEventEmitter.emit('walletBalanceUpdated', { coins: updatedBalance });

      if (typeof onSuccess === 'function') {
        onSuccess({
          coins: Number(result?.coins) || parsedCoins,
          newBalance: updatedBalance,
          result,
        });
      }

      setPaymentOverlay({
        visible: true,
        state: 'success',
        coins: Number(result?.coins) || parsedCoins,
        newBalance: updatedBalance,
        errorMessage: '',
      });
    } catch (err) {
      console.log('[DirectPlayPurchase] purchase error:', err);
      setPaymentOverlay({
        visible: true,
        state: 'failed',
        coins: parsedCoins,
        newBalance: previousBalance,
        errorMessage:
          err?.data?.message ||
          err?.message ||
          `Incase any amount was deducted, please contact ${BRAND.supportEmail}`,
      });
    } finally {
      purchasingRef.current = false;
      setPurchasing(false);
    }
  }, []);

  const retryPurchase = useCallback(() => {
    const args = lastArgsRef.current;
    if (!args) {
      closeOverlay();
      return;
    }
    startDirectPurchase(args);
  }, [closeOverlay, startDirectPurchase]);

  return {
    paymentOverlay,
    purchasing,
    startDirectPurchase,
    retryPurchase,
    closeOverlay,
  };
}

