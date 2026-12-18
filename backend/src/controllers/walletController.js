const crypto = require('crypto');
const User = require('../models/userModel');
const Transaction = require('../models/transactionModel');
const SystemSettings = require('../models/SystemSettings');
const GooglePlayPurchase = require('../models/GooglePlayPurchase');
const BillingEvent = require('../models/BillingEvent');
const ApiResponse = require('../utils/apiResponse');
const AppError = require('../utils/appError');
const PlayBillingService = require('../services/playBillingService');

const getCoinsPerDiamond = async () => {
  try {
    const settings = await SystemSettings.findOne();
    return settings?.coinToDiamondRatio ?? 10;
  } catch {
    return 10;
  }
};

const COIN_PACKAGES = [
  { id: '1',  googleProductId: 'mingo_coins_80',    offerGoogleProductId: 'mingo_coins_80_offer', purchaseOptionId: 'buy_80_coins',    coins: 80,    originalPrice: 62,    price: 62,    discount: 0,  tag: 'Starter Offer', subTag: '',               isPopular: false },
  { id: '2',  googleProductId: 'mingo_coins_300',   purchaseOptionId: 'buy_300_coins',   coins: 300,   originalPrice: 149,   price: 149,   discount: 0,  tag: '',              subTag: '',               isPopular: false },
  { id: '3',  googleProductId: 'mingo_coins_450',   purchaseOptionId: 'buy_450_coins',   coins: 450,   originalPrice: 251,   price: 251,   discount: 0,  tag: 'Most Popular',  subTag: '',               isPopular: true  },
  { id: '4',  googleProductId: 'mingo_coins_1100',  purchaseOptionId: 'buy_1100_coins',  coins: 1100,  originalPrice: 550,   price: 550,   discount: 0,  tag: 'Hot',           subTag: '',               isPopular: false },
  { id: '5',  googleProductId: 'mingo_coins_1800',  purchaseOptionId: 'buy_1800_coins',  coins: 1800,  originalPrice: 1055,  price: 1055,  discount: 0,  tag: 'Hot',           subTag: '',               isPopular: false },
  { id: '6',  googleProductId: 'mingo_coins_3500',  purchaseOptionId: 'buy_3500_coins',  coins: 3500,  originalPrice: 1549,  price: 1049,  discount: 32, tag: 'Best Value',   subTag: 'Flat ₹500 off',  isPopular: false },
  { id: '7',  googleProductId: 'mingo_coins_5000',  purchaseOptionId: 'buy_5000_coins',  coins: 5000,  originalPrice: 1999,  price: 1999,  discount: 0,  tag: 'Super Saver',  subTag: '',               isPopular: false },
  { id: '8',  googleProductId: 'mingo_coins_9000',  purchaseOptionId: 'buy_9000_coins',  coins: 9000,  originalPrice: 3251,  price: 2651,  discount: 18, tag: 'Limited Offer', subTag: 'Flat ₹600 off',  isPopular: false },
  { id: '9',  googleProductId: 'mingo_coins_15000', purchaseOptionId: 'buy_15000_coins', coins: 15000, originalPrice: 6000,  price: 3600,  discount: 40, tag: 'Value Pack',    subTag: 'Flat ₹2400 off', isPopular: false },
  { id: '10', googleProductId: 'mingo_coins_20000', purchaseOptionId: 'buy_20000_coins', coins: 20000, originalPrice: 8000,  price: 5000,  discount: 38, tag: 'Premium Pack',  subTag: 'Flat ₹3000 off', isPopular: false },
  { id: '11', googleProductId: 'mingo_coins_30000', purchaseOptionId: 'buy_30000_coins', coins: 30000, originalPrice: 12000, price: 7500,  discount: 38, tag: 'Mega Pack',     subTag: 'Flat ₹4500 off', isPopular: false },
  { id: '12', googleProductId: 'mingo_coins_50000', purchaseOptionId: 'buy_50000_coins', coins: 50000, originalPrice: 18000, price: 11000, discount: 39, tag: 'Ultimate Pack', subTag: 'Flat ₹7000 off', isPopular: false },
  { id: '13', googleProductId: 'mingo_coins_10',    purchaseOptionId: 'buy_10_coins',    coins: 10,    originalPrice: 10,    price: 10,    discount: 0,  tag: 'Mini Pack',     subTag: '',               isPopular: false },
  { id: '14', googleProductId: 'mingo_coins_75',    purchaseOptionId: 'buy_75_coins',    coins: 75,    originalPrice: 59,    price: 49,    discount: 17, tag: 'Welcome Offer', subTag: 'Flat ₹10 off',   isPopular: false, isPopupOnly: true },
];

class WalletController {
  static async _getPackages() {
    const settings = await SystemSettings.getSettings();
    return settings.coinPricing;
  }

  static async _findAllowlistedPackage(targetId) {
    if (!targetId) return null;
    const normalizedTarget = String(targetId).trim();

    let dbPackages = [];
    try {
      await SystemSettings.getSettings();
      dbPackages = (await WalletController._getPackages()) || [];
    } catch (e) {
      console.error('[Wallet] Error fetching DB packages:', e.message);
    }

    const isStarterOfferPkg = (item) =>
      String(item.id) === '1' ||
      (item.tag && item.tag.toLowerCase() === 'starter offer');

    const matchPkg = (item) =>
      item.googleProductId === normalizedTarget ||
      item.offerGoogleProductId === normalizedTarget ||
      (normalizedTarget === 'mingo_coins_80_offer' && isStarterOfferPkg(item)) ||
      item.id === normalizedTarget ||
      (item._id && item._id.toString() === normalizedTarget);

    let pkg = dbPackages.find(matchPkg);
    if (!pkg) {
      pkg = COIN_PACKAGES.find(matchPkg);
    }
    if (!pkg) return null;

    const p = pkg.toObject ? pkg.toObject() : { ...pkg };
    const baseGoogleProductId = p.googleProductId || (p.coins ? `mingo_coins_${p.coins}` : undefined);
    const offerGoogleProductId = p.offerGoogleProductId || (isStarterOfferPkg(p) ? 'mingo_coins_80_offer' : undefined);

    p.baseGoogleProductId = baseGoogleProductId;
    if (offerGoogleProductId) {
      p.offerGoogleProductId = offerGoogleProductId;
    }

    if (
      (offerGoogleProductId && normalizedTarget === offerGoogleProductId) ||
      (normalizedTarget === 'mingo_coins_80_offer' && isStarterOfferPkg(p))
    ) {
      p.googleProductId = normalizedTarget;
      p.isOfferSku = true;
    } else if (!p.googleProductId && p.coins) {
      p.googleProductId = `mingo_coins_${p.coins}`;
    }

    if (!p.purchaseOptionId && p.coins) {
      p.purchaseOptionId = `buy_${p.coins}_coins`;
    }
    return p;
  }

  static async _ensureBillingAccountId(user) {
    if (!user) return null;
    const expected = PlayBillingService.getObfuscatedAccountId(user._id);
    if (user.billingAccountId !== expected) {
      await User.updateOne({ _id: user._id }, { $set: { billingAccountId: expected } });
      user.billingAccountId = expected;
    }
    return expected;
  }

  static async _sendPurchaseNotifications(user, coinsAdded, amountPaid, transactionId) {
    try {
      const Notification = require('../models/Notification');
      const PushService = require('../services/pushService');
      const { getIo } = require('../socket');

      const title = 'Coins Credited! 🪙';
      const body = `Your wallet has been credited with ${coinsAdded} coins. Thank you for your purchase!`;

      await Notification.create({
        recipient: user._id,
        title,
        body,
        type: 'payment',
        data: {
          coins: coinsAdded,
          amount: amountPaid,
          transactionId,
        },
      });

      await PushService.sendPushNotification(user._id.toString(), {
        title,
        body,
        data: {
          type: 'payment',
          coins: coinsAdded,
          amount: amountPaid,
        },
      });

      try {
        const io = getIo();
        io.to(`user_${user._id.toString()}`).emit('new_notification', {
          title,
          body,
          type: 'payment',
          data: {
            coins: coinsAdded,
            amount: amountPaid,
            transactionId,
          },
        });
        io.to(`user_${user._id.toString()}`).emit('balance_updated', {
          coins: user.coins,
          reason: 'purchase',
        });
      } catch (sockErr) {
        console.log('[Wallet] Socket notification skipped (user disconnected):', sockErr.message);
      }
    } catch (notifErr) {
      console.error('[Wallet] Failed to send purchase notifications:', notifErr.message);
    }
  }

  static async _consumeSafely(purchaseDoc) {
    if (!purchaseDoc || purchaseDoc.consumptionState === 'CONSUMED') {
      return true;
    }
    try {
      await PlayBillingService.consumeProductPurchase(purchaseDoc.productId, purchaseDoc.purchaseToken);
      await GooglePlayPurchase.updateOne(
        { _id: purchaseDoc._id },
        { $set: { consumptionState: 'CONSUMED', consumedAt: new Date() } }
      );
      return true;
    } catch (consumeErr) {
      console.error('[PlayBilling] Consume failed (will retry safely):', {
        productId: purchaseDoc.productId,
        orderId: purchaseDoc.orderId,
        error: consumeErr?.message,
      });
      await GooglePlayPurchase.updateOne(
        { _id: purchaseDoc._id },
        { $set: { consumptionState: 'CONSUME_FAILED' } }
      );
      return false;
    }
  }

  static async _creditVerifiedPurchase({ user, pkg, purchaseToken, verification }) {
    const now = new Date();
    const isFirstPurchaseEligible = Boolean(
      user.isFirstSignup &&
      user.signupTimestamp &&
      (Date.now() - new Date(user.signupTimestamp).getTime()) < 6 * 3600 * 1000
    );

    const isFixedOfferPack = String(pkg.id) === '14' || pkg.googleProductId === 'mingo_coins_75';
    const effectiveDiscount = isFixedOfferPack
      ? (pkg.discount ?? 17)
      : (isFirstPurchaseEligible ? Math.min((pkg.discount || 0) + 50, 80) : (pkg.discount || 0));
    const effectivePrice = pkg.price ?? Math.round((pkg.originalPrice || pkg.price || 0) * (1 - effectiveDiscount / 100));

    // Atomically claim the purchaseToken once before crediting the wallet.
    let purchaseRecord;
    try {
      purchaseRecord = await GooglePlayPurchase.findOneAndUpdate(
        { purchaseToken, creditedAt: null },
        {
          $set: {
            orderId: verification.orderId || null,
            userId: user._id,
            packageId: pkg.id || '',
            productId: pkg.googleProductId,
            purchaseOptionId: verification.purchaseOptionIds?.[0] || pkg.purchaseOptionId || '',
            coinsCredited: pkg.coins,
            priceAmount: effectivePrice,
            currency: 'INR',
            purchaseState: 'PURCHASED',
            acknowledgementState: verification.acknowledgementState || '',
            obfuscatedAccountId: verification.obfuscatedExternalAccountId || user.billingAccountId || null,
            isTestPurchase: !!verification.isTestPurchase,
            verifiedAt: now,
            creditedAt: now,
            rawResponseReference: verification.raw || {},
          },
          $setOnInsert: { purchaseToken },
        },
        { upsert: true, returnDocument: 'after' }
      );
    } catch (claimErr) {
      if (claimErr?.code === 11000) {
        // Concurrent request already claimed & credited this purchaseToken.
        const existing = await GooglePlayPurchase.findOne({ purchaseToken });
        if (existing && String(existing.userId) !== String(user._id)) {
          throw new AppError('Purchase token belongs to a different account', 409);
        }
        const refreshedUser = await User.findById(user._id).select('coins');
        const existingTx = existing?.transactionId ? await Transaction.findById(existing.transactionId) : null;
        if (existing && existing.consumptionState !== 'CONSUMED') {
          await WalletController._consumeSafely(existing);
        }
        return {
          alreadyProcessed: true,
          coins: refreshedUser?.coins ?? user.coins,
          creditedCoins: existing?.coinsCredited || pkg.coins,
          consumed: existing?.consumptionState === 'CONSUMED',
          transaction: existingTx,
          purchaseRecord: existing,
        };
      }
      throw claimErr;
    }

    let updatedUser = null;
    let transaction = null;
    try {
      updatedUser = await User.findOneAndUpdate(
        { _id: user._id },
        {
          $inc: { coins: pkg.coins },
          ...(isFirstPurchaseEligible ? { $set: { isFirstSignup: false } } : {}),
        },
        { returnDocument: 'after' }
      );
      if (!updatedUser) throw new AppError('User not found', 404);

      transaction = await Transaction.create({
        userId: user._id,
        type: 'purchase',
        amount: effectivePrice,
        coins: pkg.coins,
        description: `Purchased ${pkg.coins} coins`,
        status: 'completed',
        metadata: {
          packageId: pkg.id,
          googleProductId: pkg.googleProductId,
          purchaseOptionId: verification.purchaseOptionIds?.[0] || pkg.purchaseOptionId,
          discount: effectiveDiscount,
          originalPrice: pkg.originalPrice,
          isFirstPurchase: isFirstPurchaseEligible,
          purchaseToken,
          orderId: verification.orderId || undefined,
          provider: 'google_play',
          isTestPurchase: !!verification.isTestPurchase,
          balanceAfter: updatedUser.coins,
        },
      });

      await GooglePlayPurchase.updateOne(
        { _id: purchaseRecord._id },
        { $set: { transactionId: transaction._id } }
      );
      purchaseRecord.transactionId = transaction._id;
    } catch (creditErr) {
      // Roll back coin credit and claim on failure so the user is never partially credited
      if (updatedUser) {
        await User.updateOne({ _id: user._id }, { $inc: { coins: -pkg.coins } }).catch(() => {});
      }
      await GooglePlayPurchase.updateOne(
        { _id: purchaseRecord._id },
        { $set: { creditedAt: null, purchaseState: 'PENDING', transactionId: null } }
      ).catch(() => {});
      throw creditErr;
    }

    const consumed = await WalletController._consumeSafely(purchaseRecord);
    await WalletController._sendPurchaseNotifications(updatedUser, pkg.coins, effectivePrice, transaction._id);

    return {
      alreadyProcessed: false,
      coins: updatedUser.coins,
      creditedCoins: pkg.coins,
      consumed,
      transaction,
      purchaseRecord,
    };
  }

  static async _reverseVoidedPurchase({ purchaseToken, orderId, reason = 'VOIDED' }) {
    const query = purchaseToken ? { purchaseToken } : { orderId };
    const purchase = await GooglePlayPurchase.findOne(query);
    if (!purchase || !purchase.creditedAt) {
      return { reversed: false, reason: 'No credited purchase found' };
    }
    if (purchase.purchaseState === 'VOIDED' || purchase.purchaseState === 'CANCELED') {
      return { reversed: false, reason: 'Already reversed' };
    }

    const nextState = reason === 'CANCELED' ? 'CANCELED' : 'VOIDED';
    const user = await User.findById(purchase.userId).select('coins');
    if (!user) return { reversed: false, reason: 'User not found' };

    // Deduct up to available unspent coins without creating a negative balance;
    // any unrecovered shortfall is recorded in metadata for support/fraud review.
    const coinsToReverse = Math.min(Math.max(0, user.coins), purchase.coinsCredited);
    const unrecoveredCoins = Math.max(0, purchase.coinsCredited - coinsToReverse);

    let updatedUser = user;
    if (coinsToReverse > 0) {
      updatedUser = await User.findOneAndUpdate(
        { _id: user._id, coins: { $gte: coinsToReverse } },
        { $inc: { coins: -coinsToReverse } },
        { returnDocument: 'after' }
      ) || user;
    }

    const refundTx = await Transaction.create({
      userId: purchase.userId,
      type: 'refund_adjustment',
      amount: purchase.priceAmount || 0,
      coins: -coinsToReverse,
      description: `Google Play ${nextState.toLowerCase()} adjustment (${purchase.coinsCredited} coins)`,
      status: 'completed',
      metadata: {
        googleProductId: purchase.productId,
        purchaseToken: purchase.purchaseToken,
        orderId: purchase.orderId || orderId,
        requestedReversal: purchase.coinsCredited,
        reversedCoins: coinsToReverse,
        unrecoveredCoins,
        reason,
        balanceAfter: updatedUser.coins,
      },
    });

    await GooglePlayPurchase.updateOne(
      { _id: purchase._id },
      {
        $set: {
          purchaseState: nextState,
          voidedAt: new Date(),
          refundTransactionId: refundTx._id,
        },
      }
    );

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      io.to(`user_${purchase.userId.toString()}`).emit('balance_updated', {
        coins: updatedUser.coins,
        reason: 'refund_adjustment',
      });
    } catch (_) {}

    return {
      reversed: true,
      reversedCoins: coinsToReverse,
      unrecoveredCoins,
      refundTransactionId: refundTx._id,
    };
  }

  static async getBalance(req, res, next) {
    try {
      const user = await User.findById(req.user.id).select('coins isFirstSignup signupTimestamp billingAccountId');
      if (!user) throw new AppError('User not found', 404);

      const obfuscatedAccountId = await WalletController._ensureBillingAccountId(user);
      const isFirstPurchaseEligible = user.isFirstSignup && user.signupTimestamp &&
        (Date.now() - new Date(user.signupTimestamp).getTime()) < 6 * 3600 * 1000;

      const rate = await getCoinsPerDiamond();
      return ApiResponse.success(res, {
        coins: user.coins,
        diamonds: Math.floor(user.coins / rate),
        isFirstPurchaseEligible,
        signupTimestamp: user.signupTimestamp,
        obfuscatedAccountId,
      }, 'Balance retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async getPackages(req, res, next) {
    try {
      const user = await User.findById(req.user.id).select('isFirstSignup signupTimestamp billingAccountId');
      if (!user) throw new AppError('User not found', 404);

      const obfuscatedAccountId = await WalletController._ensureBillingAccountId(user);
      const isFirstPurchaseEligible = user.isFirstSignup && user.signupTimestamp &&
        (Date.now() - new Date(user.signupTimestamp).getTime()) < 6 * 3600 * 1000;

      const settings = await SystemSettings.getSettings();
      const count = settings.activePackagesCount || 13;
      const allDbPackages = (await WalletController._getPackages()) || [];
      const dbPackages = allDbPackages
        .filter((p) => !p.isPopupOnly && String(p.id) !== '14' && p.googleProductId !== 'mingo_coins_75')
        .slice(0, count);
      const packages = dbPackages.map((pkg) => {
        const p = pkg.toObject ? pkg.toObject() : pkg;
        const baseGoogleProductId = p.googleProductId || `mingo_coins_${p.coins}`;
        const offerGoogleProductId = p.offerGoogleProductId
          || (String(p.id) === '1' || (p.tag && p.tag.toLowerCase() === 'starter offer') ? 'mingo_coins_80_offer' : undefined);
        const useStarterOfferSku = Boolean(isFirstPurchaseEligible && offerGoogleProductId);
        const isFixedOfferPack = String(p.id) === '14' || baseGoogleProductId === 'mingo_coins_75';
        const effectiveDiscount = isFixedOfferPack
          ? (p.discount ?? 17)
          : (isFirstPurchaseEligible ? Math.min((p.discount || 0) + 50, 80) : (p.discount || 0));
        const effectivePrice = isFixedOfferPack
          ? (p.price ?? 49)
          : (isFirstPurchaseEligible
            ? Math.round((p.originalPrice || p.price) * (1 - effectiveDiscount / 100))
            : (p.price ?? Math.round((p.originalPrice || p.price) * (1 - effectiveDiscount / 100))));

        return {
          ...p,
          baseGoogleProductId,
          ...(offerGoogleProductId ? { offerGoogleProductId } : {}),
          googleProductId: useStarterOfferSku ? offerGoogleProductId : baseGoogleProductId,
          purchaseOptionId: p.purchaseOptionId || `buy_${p.coins}_coins`,
          discount: effectiveDiscount,
          price: effectivePrice,
          isFirstPurchaseBonus: isFirstPurchaseEligible,
        };
      });

      return ApiResponse.success(res, {
        packages,
        isFirstPurchaseEligible,
        obfuscatedAccountId,
      }, 'Packages retrieved');
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/wallet/purchase & POST /api/wallet/google-play/verify & POST /api/billing/google-play/verify
   * Verifies the Google Play purchaseToken server-side, credits the wallet exactly once,
   * and consumes the purchase via the Play Developer API.
   */
  static async purchaseCoins(req, res, next) {
    try {
      const { packageId, productId, purchaseToken } = req.body || {};
      const targetId = productId || packageId;

      if (!targetId || typeof targetId !== 'string') {
        throw new AppError('productId is required', 400);
      }
      if (!purchaseToken || typeof purchaseToken !== 'string' || purchaseToken.trim().length < 8) {
        throw new AppError('Valid Google Play purchaseToken is required', 400);
      }

      const cleanToken = purchaseToken.trim();
      const pkg = await WalletController._findAllowlistedPackage(targetId);
      if (!pkg) {
        throw new AppError('Invalid or inactive coin package', 400);
      }

      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);
      const expectedObfuscatedId = await WalletController._ensureBillingAccountId(user);

      // 1. Fast idempotency check before calling Google API
      const existingPurchase = await GooglePlayPurchase.findOne({ purchaseToken: cleanToken });
      if (existingPurchase?.creditedAt) {
        if (String(existingPurchase.userId) !== String(user._id)) {
          throw new AppError('Purchase token belongs to a different account', 409);
        }
        const existingTx = existingPurchase.transactionId
          ? await Transaction.findById(existingPurchase.transactionId)
          : null;
        const consumed = await WalletController._consumeSafely(existingPurchase);
        return ApiResponse.success(res, {
          verified: true,
          alreadyProcessed: true,
          consumed,
          creditedCoins: existingPurchase.coinsCredited,
          coins: user.coins,
          walletBalance: user.coins,
          transaction: existingTx
            ? {
                id: existingTx._id,
                coins: existingTx.coins,
                amount: existingTx.amount,
              }
            : {
                id: existingPurchase.transactionId,
                coins: existingPurchase.coinsCredited,
                amount: existingPurchase.priceAmount,
              },
        }, 'Purchase already verified');
      }

      // 2. Verify purchase directly with Google Play Developer API
      if (!PlayBillingService.isConfigured()) {
        throw new AppError('Google Play server verification is not configured', 503);
      }

      const verification = await PlayBillingService.verifyProductPurchase(pkg.googleProductId, cleanToken);

      if (verification.purchaseState === 'PENDING') {
        await GooglePlayPurchase.findOneAndUpdate(
          { purchaseToken: cleanToken },
          {
            $set: {
              orderId: verification.orderId || null,
              userId: user._id,
              packageId: pkg.id || '',
              productId: pkg.googleProductId,
              purchaseOptionId: verification.purchaseOptionIds?.[0] || pkg.purchaseOptionId || '',
              coinsCredited: pkg.coins,
              purchaseState: 'PENDING',
              obfuscatedAccountId: verification.obfuscatedExternalAccountId || expectedObfuscatedId,
              isTestPurchase: !!verification.isTestPurchase,
              verifiedAt: new Date(),
              rawResponseReference: verification.raw || {},
            },
          },
          { upsert: true, returnDocument: 'after' }
        );

        return res.status(202).json({
          success: true,
          message: 'Payment is pending confirmation from Google Play',
          data: {
            verified: false,
            pending: true,
            purchaseState: 'PENDING',
            coins: user.coins,
            walletBalance: user.coins,
          },
        });
      }

      if (verification.purchaseState !== 'PURCHASED') {
        await GooglePlayPurchase.updateOne(
          { purchaseToken: cleanToken },
          {
            $set: {
              purchaseState: 'CANCELED',
              verifiedAt: new Date(),
              rawResponseReference: verification.raw || {},
            },
          }
        );
        throw new AppError(`Purchase could not be verified (state: ${verification.purchaseState})`, 400);
      }

      if (
        Array.isArray(verification.productIds) &&
        verification.productIds.length > 0 &&
        !verification.productIds.includes(pkg.googleProductId)
      ) {
        throw new AppError('Verified Google Play product does not match requested package', 400);
      }

      if (
        verification.obfuscatedExternalAccountId &&
        verification.obfuscatedExternalAccountId !== expectedObfuscatedId
      ) {
        throw new AppError('Purchase account identifier mismatch', 403);
      }

      // 3. Atomically credit wallet & consume purchase
      const result = await WalletController._creditVerifiedPurchase({
        user,
        pkg,
        purchaseToken: cleanToken,
        verification,
      });

      return ApiResponse.success(res, {
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        consumed: result.consumed,
        creditedCoins: result.creditedCoins,
        coins: result.coins,
        walletBalance: result.coins,
        transaction: {
          id: result.transaction?._id,
          coins: result.transaction?.coins ?? result.creditedCoins,
          amount: result.transaction?.amount ?? pkg.price,
          discount: result.transaction?.metadata?.discount ?? 0,
        },
      }, result.alreadyProcessed ? 'Purchase already verified' : 'Coins purchased successfully');
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/wallet/spend
   * Atomic debit endpoint with optional idempotency key to prevent concurrent double-spend.
   */
  static async spendCoins(req, res, next) {
    try {
      const { feature, amount, idempotencyKey, description } = req.body || {};
      const coinsToSpend = parseInt(amount, 10);
      if (!Number.isFinite(coinsToSpend) || coinsToSpend <= 0) {
        throw new AppError('Valid positive coin amount is required', 400);
      }

      if (idempotencyKey) {
        const existingTx = await Transaction.findOne({
          userId: req.user.id,
          type: 'call_debit',
          'metadata.idempotencyKey': String(idempotencyKey),
        });
        if (existingTx) {
          const user = await User.findById(req.user.id).select('coins');
          return ApiResponse.success(res, {
            alreadyProcessed: true,
            coins: user?.coins ?? 0,
            transactionId: existingTx._id,
          }, 'Spend already processed');
        }
      }

      const updatedUser = await User.findOneAndUpdate(
        { _id: req.user.id, coins: { $gte: coinsToSpend } },
        { $inc: { coins: -coinsToSpend } },
        { returnDocument: 'after' }
      );
      if (!updatedUser) {
        throw new AppError('Insufficient coin balance', 400);
      }

      const tx = await Transaction.create({
        userId: updatedUser._id,
        type: 'call_debit',
        amount: 0,
        coins: -coinsToSpend,
        description: description || `Spent ${coinsToSpend} coins on ${feature || 'service'}`,
        status: 'completed',
        metadata: {
          feature: feature || 'service',
          ...(idempotencyKey ? { idempotencyKey: String(idempotencyKey) } : {}),
          balanceAfter: updatedUser.coins,
        },
      });

      return ApiResponse.success(res, {
        coins: updatedUser.coins,
        spentCoins: coinsToSpend,
        transactionId: tx._id,
      }, 'Coins debited');
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/wallet/google-play/rtdn & POST /api/billing/google-play/rtdn
   * Receives Google Cloud Pub/Sub Real-Time Developer Notifications.
   */
  static async handleGooglePlayRtdn(req, res) {
    try {
      const authCheck = await PlayBillingService.verifyPubSubPushAuth(req);
      if (!authCheck.valid) {
        return res.status(401).json({ success: false, message: authCheck.reason });
      }

      const parsed = PlayBillingService.parseRtdnNotification(req.body);
      if (!parsed) {
        return res.status(400).json({ success: false, message: 'Invalid Pub/Sub payload' });
      }

      const eventMeta = parsed.oneTimeProductNotification || parsed.voidedPurchaseNotification;
      const eventName = parsed.testNotification ? 'TEST_NOTIFICATION' : (eventMeta?.eventName || 'OTHER');

      // Deduplicate Pub/Sub deliveries by messageId
      let billingEvent;
      try {
        billingEvent = await BillingEvent.create({
          messageId: parsed.messageId,
          notificationType: parsed.oneTimeProductNotification?.notificationType ?? null,
          eventName,
          purchaseToken: eventMeta?.purchaseToken || null,
          productId: parsed.oneTimeProductNotification?.sku || null,
          receivedAt: new Date(),
          processingStatus: 'received',
          details: { packageName: parsed.packageName, eventTimeMillis: parsed.eventTimeMillis },
        });
      } catch (dupErr) {
        if (dupErr?.code === 11000) {
          return res.status(200).json({ success: true, duplicate: true });
        }
        throw dupErr;
      }

      if (parsed.testNotification || !eventMeta?.purchaseToken) {
        await BillingEvent.updateOne(
          { _id: billingEvent._id },
          { $set: { processingStatus: 'ignored', processedAt: new Date() } }
        );
        return res.status(200).json({ success: true, ignored: true });
      }

      const token = eventMeta.purchaseToken;
      const sku = parsed.oneTimeProductNotification?.sku || null;

      if (parsed.voidedPurchaseNotification || parsed.oneTimeProductNotification?.notificationType === 2) {
        const reason = parsed.voidedPurchaseNotification ? 'VOIDED' : 'CANCELED';
        const result = await WalletController._reverseVoidedPurchase({
          purchaseToken: token,
          orderId: parsed.voidedPurchaseNotification?.orderId,
          reason,
        });
        await BillingEvent.updateOne(
          { _id: billingEvent._id },
          { $set: { processingStatus: 'processed', processedAt: new Date(), details: result } }
        );
        return res.status(200).json({ success: true, ...result });
      }

      if (parsed.oneTimeProductNotification?.notificationType === 1 && PlayBillingService.isConfigured()) {
        const verification = await PlayBillingService.verifyProductPurchase(sku, token);
        const existing = await GooglePlayPurchase.findOne({ purchaseToken: token });

        if (verification.purchaseState === 'PURCHASED' && (!existing || !existing.creditedAt)) {
          const resolvedSku = verification.productIds?.[0] || sku;
          const pkg = await WalletController._findAllowlistedPackage(resolvedSku);
          let user = existing?.userId ? await User.findById(existing.userId) : null;
          if (!user && verification.obfuscatedExternalAccountId) {
            user = await User.findOne({ billingAccountId: verification.obfuscatedExternalAccountId });
          }

          if (pkg && user) {
            await WalletController._creditVerifiedPurchase({
              user,
              pkg,
              purchaseToken: token,
              verification,
            });
          }
        } else if (verification.purchaseState === 'CANCELED' && existing?.creditedAt) {
          await WalletController._reverseVoidedPurchase({
            purchaseToken: token,
            orderId: verification.orderId,
            reason: 'CANCELED',
          });
        }
      }

      await BillingEvent.updateOne(
        { _id: billingEvent._id },
        { $set: { processingStatus: 'processed', processedAt: new Date() } }
      );
      return res.status(200).json({ success: true });
    } catch (err) {
      console.error('[PlayBilling] RTDN processing error:', err.message);
      return res.status(500).json({ success: false, message: 'RTDN processing error' });
    }
  }

  /**
   * Reconciles pending purchases, unconsumed purchases, and Google Play Voided Purchases.
   */
  static async reconcilePlayPurchases() {
    if (!PlayBillingService.isConfigured()) return;

    try {
      // 1. Retry unconsumed purchased tokens
      const unconsumed = await GooglePlayPurchase.find({
        purchaseState: 'PURCHASED',
        consumptionState: { $ne: 'CONSUMED' },
      }).limit(25);

      for (const purchase of unconsumed) {
        await WalletController._consumeSafely(purchase);
      }

      // 2. Check pending purchases (last 3 days)
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000);
      const pendingPurchases = await GooglePlayPurchase.find({
        purchaseState: 'PENDING',
        createdAt: { $gte: threeDaysAgo },
      }).limit(25);

      for (const pending of pendingPurchases) {
        try {
          const verification = await PlayBillingService.verifyProductPurchase(pending.productId, pending.purchaseToken);
          if (verification.purchaseState === 'PURCHASED') {
            const pkg = await WalletController._findAllowlistedPackage(pending.productId);
            const user = await User.findById(pending.userId);
            if (pkg && user) {
              await WalletController._creditVerifiedPurchase({
                user,
                pkg,
                purchaseToken: pending.purchaseToken,
                verification,
              });
            }
          } else if (verification.purchaseState === 'CANCELED') {
            await GooglePlayPurchase.updateOne({ _id: pending._id }, { $set: { purchaseState: 'CANCELED' } });
          }
        } catch (err) {
          console.error('[PlayBilling] Pending reconciliation failed:', err.message);
        }
      }

      // 3. Reconcile voided purchases from last 24h
      const startTime = Date.now() - 24 * 3600 * 1000;
      const voidedData = await PlayBillingService.listVoidedPurchases({ startTime });
      for (const voided of voidedData.voidedPurchases || []) {
        if (voided.purchaseToken || voided.orderId) {
          await WalletController._reverseVoidedPurchase({
            purchaseToken: voided.purchaseToken,
            orderId: voided.orderId,
            reason: 'VOIDED',
          });
        }
      }
    } catch (err) {
      console.error('[PlayBilling] Reconciliation job failed:', err.message);
    }
  }

  static async getTransactions(req, res, next) {
    try {
      const { page = 1, limit = 20, type } = req.query;
      const query = { userId: req.user.id };

      if (type === 'Gifts') query.type = { $in: ['gift_send', 'gift_receive'] };
      else if (type === 'Sessions') query.type = { $in: ['call_debit', 'call_credit'] };
      else if (type === 'Recharges') query.type = { $in: ['purchase', 'refund_adjustment'] };

      const rawTransactions = await Transaction.find(query)
        .populate({
          path: 'metadata.sessionId',
          populate: [
            { path: 'listenerId', select: 'name username' },
            { path: 'userId', select: 'name username' },
          ],
        })
        .sort({ createdAt: -1 });

      const consolidated = [];
      const sessionMap = new Map();

      for (const tx of rawTransactions) {
        const isSessionTx = tx.type === 'call_debit' || tx.type === 'call_credit';
        const sessObj = tx.metadata?.sessionId;
        const sessId = sessObj?._id ? sessObj._id.toString() : (tx.metadata?.sessionId ? tx.metadata.sessionId.toString() : null);

        if (isSessionTx && sessId) {
          const groupKey = `${tx.type}_${sessId}`;
          if (sessionMap.has(groupKey)) {
            const existingIndex = sessionMap.get(groupKey);
            const target = consolidated[existingIndex];

            target.coins = (target.coins || 0) + (tx.coins || 0);
            target.amount = Math.round(((target.amount || 0) + (tx.amount || 0)) * 100) / 100;

            if (new Date(tx.createdAt) > new Date(target.createdAt)) {
              target.createdAt = tx.createdAt;
            }

            const sessionDoc = target.metadata?.sessionId;
            const callType = sessionDoc?.callType || 'audio';
            const rate = callType === 'video' ? 40 : 10;
            const computedDuration = Math.max(1, Math.round(Math.abs(target.coins) / rate));
            const duration = sessionDoc?.duration || computedDuration;

            if (tx.type === 'call_debit') {
              target.description = `${callType} call session (${duration} min)`;
            } else {
              target.description = `${callType} call earnings (${duration} min)`;
            }
          } else {
            const txObj = tx.toObject ? tx.toObject() : { ...tx };
            sessionMap.set(groupKey, consolidated.length);
            consolidated.push(txObj);
          }
        } else {
          consolidated.push(tx.toObject ? tx.toObject() : { ...tx });
        }
      }

      consolidated.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 20;
      const total = consolidated.length;
      const paginatedTransactions = consolidated.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, { transactions: paginatedTransactions, total }, 'Transactions retrieved');
    } catch (err) {
      next(err);
    }
  }

  static async checkBalance(req, res, next) {
    try {
      const { feature } = req.query; // 'chat', 'audio', 'video'
      const user = await User.findById(req.user.id).select('coins');
      if (!user) throw new AppError('User not found', 404);

      const costs = { chat: 10, audio: 10, video: 40 };
      const requiredCoins = costs[feature] || 10;
      const hasSufficient = user.coins >= requiredCoins;
      const rate = await getCoinsPerDiamond();

      return ApiResponse.success(res, {
        coins: user.coins,
        diamonds: Math.floor(user.coins / rate),
        hasSufficient,
        requiredCoins,
        feature: feature || 'chat',
      }, hasSufficient ? 'Sufficient balance' : 'Insufficient balance');
    } catch (err) {
      next(err);
    }
  }

  static async getPromoConfig(req, res, next) {
    try {
      const SampleListener = require('../models/SampleListener');
      const settings = await SystemSettings.getSettings();
      await SampleListener.ensureSeeded(settings);

      const marketingDefaults = {
        enabled: true,
        showOnLogin: true,
        showAfterCall: true,
        callFrequency: 1,
        cooldownMinutes: 0,
      };
      const limitedOfferDefaults = {
        subtitle: 'Limited Time Offer',
        title: '',
        iconType: 'gift_image',
        customImageUrl: '',
        pricingMode: 'package',
        packageId: '1',
        customCoins: 80,
        customOriginalPrice: 62,
        customNewPrice: 31,
        ctaText: '',
      };
      const simDefaults = {
        enabled: true,
        firstLoginOnly: false,
        delaySeconds: 4,
        cooldownMinutes: 0,
        callType: 'audio',
        callerName: '',
        callerAvatarIndex: 2,
        popupTitle: 'Oops! Low Balance',
        popupMessage: "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.",
        rechargeAmount: 49,
        benefitAmount: 59,
        ctaText: 'Recharge ₹49 Now',
      };

      const marketingRaw = settings.marketingPopup?.toObject?.() || settings.marketingPopup || {};
      const limitedOfferRaw = settings.limitedOfferPopup?.toObject?.() || settings.limitedOfferPopup || {};
      const simRaw = settings.emptyWalletSimulation?.toObject?.() || settings.emptyWalletSimulation || {};

      const coinPackages = settings.coinPricing || COIN_PACKAGES;
      const starterPkg = coinPackages.find((p) => String(p.id) === '1' || (p.tag && p.tag.toLowerCase() === 'starter offer')) || coinPackages[0];
      const starterOfferProductId = starterPkg?.offerGoogleProductId || 'mingo_coins_80_offer';
      const pack49 = coinPackages.find((p) => String(p.id) === '14' || p.googleProductId === 'mingo_coins_75' || Number(p.price) === 49);

      let sampleCallerPool = [];
      if (settings.sampleListenersEnabled !== false) {
        sampleCallerPool = await SampleListener.find({ isEnabled: true })
          .select('name category gender avatarIndex')
          .lean();
      }

      return ApiResponse.success(res, {
        marketingPopup: { ...marketingDefaults, ...marketingRaw },
        limitedOfferPopup: { ...limitedOfferDefaults, ...limitedOfferRaw, starterOfferProductId },
        emptyWalletSimulation: {
          ...simDefaults,
          ...simRaw,
          offerPackageId: String(pack49?.id || '14'),
          offerGoogleProductId: pack49?.googleProductId || 'mingo_coins_75',
          offerCoins: Number(simRaw.offerCoins || pack49?.coins || 75),
        },
        sampleListenersEnabled: settings.sampleListenersEnabled !== false,
        sampleCallerPool,
      }, 'Promo configuration retrieved');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = WalletController;
