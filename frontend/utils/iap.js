import { Platform, TurboModuleRegistry } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { walletAPI } from './api';
import { socketService } from './socket';

let iapModule = null;
let iapLoadAttempted = false;

const isNitroAvailable = () => {
  if (global?.NitroModulesProxy != null) return true;
  try {
    return TurboModuleRegistry.get('NitroModules') != null;
  } catch {
    return false;
  }
};

const getIapModule = () => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  if (Constants.appOwnership === 'expo' || Constants.executionEnvironment === 'storeClient') {
    return null;
  }
  if (!iapLoadAttempted) {
    iapLoadAttempted = true;
    // Check non-throwing registry first: Metro's guardedLoadModule reports any
    // module-level throw inside require('react-native-iap') as a fatal RedBox
    // before this try/catch can intercept it.
    if (!isNitroAvailable()) {
      console.warn('[IAP] Native NitroModules not found in this binary; rebuild the native app to enable Google Play Billing.');
      iapModule = null;
      return null;
    }
    try {
      iapModule = require('react-native-iap');
    } catch (e) {
      console.warn('[IAP] Native react-native-iap unavailable in this runtime:', e?.message);
      iapModule = null;
    }
  }
  return iapModule;
};

class IAPService {
  constructor() {
    this.isConnected = false;
    this.connectPromise = null;
    this.purchaseUpdateSub = null;
    this.purchaseErrorSub = null;
    this.inFlightTokens = new Set();
    this.activeWaiters = new Map(); // productId -> [{ resolve, reject, timer }]
    this.productCache = new Map();
  }

  isSupportedRuntime() {
    return !!getIapModule();
  }

  async ensureConnected() {
    const iap = getIapModule();
    if (!iap) {
      throw new Error('Google Play Billing requires a native Android build (not Expo Go).');
    }
    if (this.isConnected) {
      this._attachListeners(iap);
      return true;
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = (async () => {
      try {
        await iap.initConnection();
        this.isConnected = true;
        // Attach listeners strictly AFTER initConnection resolves so Nitro is ready
        this._attachListeners(iap);
        return true;
      } catch (err) {
        this.isConnected = false;
        throw err;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
  }

  _attachListeners(iap) {
    if (!this.purchaseUpdateSub) {
      this.purchaseUpdateSub = iap.purchaseUpdatedListener(async (purchase) => {
        try {
          const outcome = await this.processPurchase(purchase);
          this._resolveWaiters(purchase?.productId, outcome);
        } catch (err) {
          this._rejectWaiters(purchase?.productId, err);
        }
      });
    }

    if (!this.purchaseErrorSub) {
      this.purchaseErrorSub = iap.purchaseErrorListener((error) => {
        const code = String(error?.code || '').toLowerCase();
        const msg = String(error?.message || '').toLowerCase();

        if (code === 'user-cancelled' || code === 'e_user_cancelled' || msg.includes('cancel')) {
          this._resolveAllWaiters({ status: 'cancelled', error });
          return;
        }

        if (code === 'pending' || code === 'deferred-payment') {
          this._resolveAllWaiters({ status: 'pending', error });
          return;
        }

        if (code === 'already-owned') {
          // Recover stuck unconsumed item automatically
          this.recoverPendingPurchases().catch(() => {});
          this._rejectAllWaiters(new Error('You already own this unconsumed purchase. Restoring it now — please try again in a moment.'));
          return;
        }

        if (code === 'service-disconnected' || code === 'connection-closed') {
          this.isConnected = false;
        }

        this._rejectAllWaiters(new Error(error?.message || 'Google Play checkout failed'));
      });
    }
  }

  _addWaiter(productId, resolve, reject) {
    const list = this.activeWaiters.get(productId) || [];
    const timer = setTimeout(() => {
      this._removeWaiter(productId, waiter);
      reject(new Error('Payment verification timed out. If charged, coins will be credited automatically on resume.'));
    }, 120000);
    const waiter = { resolve, reject, timer };
    list.push(waiter);
    this.activeWaiters.set(productId, list);
    return waiter;
  }

  _removeWaiter(productId, target) {
    const list = this.activeWaiters.get(productId);
    if (!list) return;
    const filtered = list.filter((w) => w !== target);
    clearTimeout(target.timer);
    if (filtered.length === 0) {
      this.activeWaiters.delete(productId);
    } else {
      this.activeWaiters.set(productId, filtered);
    }
  }

  _resolveWaiters(productId, value) {
    const list = productId ? this.activeWaiters.get(productId) : null;
    if (!list || list.length === 0) {
      this._resolveAllWaiters(value);
      return;
    }
    this.activeWaiters.delete(productId);
    list.forEach((w) => {
      clearTimeout(w.timer);
      w.resolve(value);
    });
  }

  _rejectWaiters(productId, err) {
    const list = productId ? this.activeWaiters.get(productId) : null;
    if (!list || list.length === 0) {
      this._rejectAllWaiters(err);
      return;
    }
    this.activeWaiters.delete(productId);
    list.forEach((w) => {
      clearTimeout(w.timer);
      w.reject(err);
    });
  }

  _resolveAllWaiters(value) {
    for (const [, list] of this.activeWaiters.entries()) {
      list.forEach((w) => {
        clearTimeout(w.timer);
        w.resolve(value);
      });
    }
    this.activeWaiters.clear();
  }

  _rejectAllWaiters(err) {
    for (const [, list] of this.activeWaiters.entries()) {
      list.forEach((w) => {
        clearTimeout(w.timer);
        w.reject(err);
      });
    }
    this.activeWaiters.clear();
  }

  async fetchPlayProducts(skus) {
    const cleanSkus = [...new Set((skus || []).filter(Boolean))];
    if (cleanSkus.length === 0) return new Map();

    const iap = getIapModule();
    if (!iap) return new Map();

    await this.ensureConnected();
    const products = await iap.fetchProducts({ skus: cleanSkus, type: 'in-app' });
    const map = new Map();

    for (const p of products || []) {
      const offerToken =
        p?.discountOffers?.[0]?.offerTokenAndroid ||
        p?.oneTimePurchaseOfferDetailsAndroid?.[0]?.offerToken ||
        null;

      const normalized = {
        id: p.id,
        displayPrice: p.displayPrice,
        price: p.price,
        currency: p.currency,
        offerToken,
        raw: p,
      };
      map.set(p.id, normalized);
      this.productCache.set(p.id, normalized);
    }

    return map;
  }

  async processPurchase(purchase) {
    if (!purchase) return { status: 'failed' };

    const token = purchase.purchaseToken;
    const productId = purchase.productId;

    if (purchase.purchaseState === 'pending') {
      return {
        status: 'pending',
        productId,
        purchase,
      };
    }

    if (!token || !productId) {
      throw new Error('Incomplete Google Play purchase payload');
    }

    if (this.inFlightTokens.has(token)) {
      return { status: 'pending', productId, purchase };
    }

    this.inFlightTokens.add(token);
    try {
      const verifyRes = await walletAPI.verifyGooglePlayPurchase({
        productId,
        purchaseToken: token,
      });

      const data = verifyRes?.data || {};
      if (data.pending || data.purchaseState === 'PENDING') {
        return {
          status: 'pending',
          productId,
          coins: data.coins,
          purchase,
        };
      }

      if (!data.verified) {
        throw new Error(verifyRes?.message || 'Purchase verification failed');
      }

      // Finish/consume client-side only if server consumption didn't already complete;
      // ignore benign "item not owned / already consumed" responses.
      const iap = getIapModule();
      if (iap && !data.consumed) {
        try {
          await iap.finishTransaction({ purchase, isConsumable: true });
        } catch (finishErr) {
          const msg = String(finishErr?.message || finishErr?.code || '').toLowerCase();
          if (!msg.includes('not owned') && !msg.includes('item-not-owned') && !msg.includes('already')) {
            console.warn('[IAP] finishTransaction warning:', finishErr?.message);
          }
        }
      }

      socketService.triggerLocalEvent('wallet_balance_updated', {
        coins: data.coins,
        creditedCoins: data.creditedCoins,
      });

      return {
        status: 'success',
        productId,
        coins: data.coins,
        creditedCoins: data.creditedCoins,
        alreadyProcessed: !!data.alreadyProcessed,
        purchase,
      };
    } finally {
      this.inFlightTokens.delete(token);
    }
  }

  async buyCoinProduct({ productId, obfuscatedAccountId, offerToken }) {
    if (!productId) {
      throw new Error('Missing Google Play product ID');
    }

    const iap = getIapModule();
    if (!iap) {
      throw new Error('Google Play Billing requires a native Android build.');
    }

    await this.ensureConnected();

    // Always query fresh ProductDetails before launching billing flow (per Play Billing guide)
    const freshProducts = await this.fetchPlayProducts([productId]);
    const playProduct = freshProducts.get(productId);
    if (!playProduct) {
      throw new Error('This coin package is currently unavailable in Google Play.');
    }

    const resolvedOfferToken = offerToken || playProduct.offerToken || null;

    return new Promise(async (resolve, reject) => {
      const waiter = this._addWaiter(productId, resolve, reject);
      try {
        await iap.requestPurchase({
          request: {
            google: {
              skus: [productId],
              ...(obfuscatedAccountId ? { obfuscatedAccountId } : {}),
              ...(resolvedOfferToken ? { offerToken: resolvedOfferToken } : {}),
            },
          },
          type: 'in-app',
        });
      } catch (err) {
        this._removeWaiter(productId, waiter);
        const code = String(err?.code || '').toLowerCase();
        const msg = String(err?.message || '').toLowerCase();
        if (code === 'user-cancelled' || code === 'e_user_cancelled' || msg.includes('cancel')) {
          resolve({ status: 'cancelled', error: err });
          return;
        }
        if (code === 'pending' || code === 'deferred-payment') {
          resolve({ status: 'pending', error: err });
          return;
        }
        reject(err);
      }
    });
  }

  async recoverPendingPurchases() {
    try {
      const iap = getIapModule();
      if (!iap) return [];
      const jwt = await AsyncStorage.getItem('token');
      if (!jwt) return [];

      await this.ensureConnected();
      const purchases = await iap.getAvailablePurchases();
      if (!Array.isArray(purchases) || purchases.length === 0) return [];

      const results = [];
      for (const purchase of purchases) {
        try {
          const outcome = await this.processPurchase(purchase);
          results.push(outcome);
        } catch (err) {
          console.warn('[IAP] Recovery failed for purchase:', purchase?.productId, err?.message);
        }
      }
      return results;
    } catch (err) {
      console.warn('[IAP] recoverPendingPurchases skipped:', err?.message);
      return [];
    }
  }

  async dispose() {
    this._rejectAllWaiters(new Error('Billing connection closed'));
    if (this.purchaseUpdateSub) {
      this.purchaseUpdateSub.remove();
      this.purchaseUpdateSub = null;
    }
    if (this.purchaseErrorSub) {
      this.purchaseErrorSub.remove();
      this.purchaseErrorSub = null;
    }
    const iap = getIapModule();
    if (iap && this.isConnected) {
      try {
        await iap.endConnection();
      } catch (_) {}
    }
    this.isConnected = false;
  }
}

export const iapService = new IAPService();
export default iapService;

