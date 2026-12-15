const crypto = require('crypto');
const { google } = require('googleapis');
const BRAND = require('../config/brand');

const ONE_TIME_NOTIFICATION_TYPES = {
  1: 'ONE_TIME_PRODUCT_PURCHASED',
  2: 'ONE_TIME_PRODUCT_CANCELED',
};

const LEGACY_STATE_MAP = {
  0: 'PURCHASED',
  1: 'CANCELED',
  2: 'PENDING',
};

class PlayBillingService {
  static getPackageName() {
    // Active: TalkMingo (com.talkmingo.app)
    // TukTuk: 'com.tuktuk.mobile'
    return process.env.GOOGLE_PLAY_PACKAGE_NAME || BRAND.packageName || 'com.talkmingo.app';
  }

  static isConfigured() {
    if (process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) return true;
    return !!(process.env.GOOGLE_PLAY_CLIENT_EMAIL && process.env.GOOGLE_PLAY_PRIVATE_KEY);
  }

  /**
   * Produces a deterministic, non-PII obfuscated account ID (<= 64 chars)
   * matching BillingFlowParams.setObfuscatedAccountId on Android.
   */
  static getObfuscatedAccountId(userId) {
    if (!userId) return null;
    return crypto.createHash('sha256').update(String(userId)).digest('hex');
  }

  /**
   * Initializes the Google APIs Android Publisher v3 client using service account credentials.
   */
  static getPublisherClient() {
    let email = process.env.GOOGLE_PLAY_CLIENT_EMAIL;
    let privateKey = process.env.GOOGLE_PLAY_PRIVATE_KEY;

    if ((!email || !privateKey) && process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
      try {
        const parsed = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
        email = parsed.client_email;
        privateKey = parsed.private_key;
      } catch (err) {
        throw new Error('Invalid GOOGLE_PLAY_SERVICE_ACCOUNT_JSON format');
      }
    }

    if (privateKey) {
      if (
        (privateKey.startsWith('"') && privateKey.endsWith('"')) ||
        (privateKey.startsWith("'") && privateKey.endsWith("'"))
      ) {
        privateKey = privateKey.slice(1, -1);
      }
      privateKey = privateKey.replace(/\\n/g, '\n');
    }

    if (!email || !privateKey) {
      throw new Error('Google Play service-account credentials are not configured');
    }

    const auth = new google.auth.JWT({
      email,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });

    return google.androidpublisher({
      version: 'v3',
      auth,
    });
  }

  /**
   * Verifies a one-time product purchase using Google Play Developer API v2
   * (purchases.productsv2.getproductpurchasev2), normalizing the response shape.
   */
  static async verifyProductPurchase(productId, purchaseToken) {
    if (!purchaseToken || typeof purchaseToken !== 'string') {
      throw new Error('purchaseToken is required for Google Play verification');
    }

    const packageName = this.getPackageName();
    const playDeveloperApi = this.getPublisherClient();

    try {
      const response = await playDeveloperApi.purchases.productsv2.getproductpurchasev2({
        packageName,
        token: purchaseToken,
      });

      const data = response.data || {};
      const lineItems = Array.isArray(data.productLineItem) ? data.productLineItem : [];
      const productIds = lineItems.map((item) => item?.productId).filter(Boolean);
      const purchaseOptionIds = lineItems
        .map((item) => item?.productOfferDetails?.purchaseOptionId)
        .filter(Boolean);
      const consumptionStates = lineItems
        .map((item) => item?.productOfferDetails?.consumptionState)
        .filter(Boolean);

      const rawState = data.purchaseStateContext?.purchaseState || 'PURCHASE_STATE_UNSPECIFIED';
      const normalizedState =
        rawState === 'PURCHASED' || rawState === 'PENDING' || rawState === 'CANCELED'
          ? rawState
          : rawState;

      return {
        apiVersion: 'v2',
        packageName,
        orderId: data.orderId || null,
        purchaseState: normalizedState,
        productIds,
        purchaseOptionIds,
        consumptionState: consumptionStates[0] || 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
        acknowledgementState: data.acknowledgementState || '',
        obfuscatedExternalAccountId: data.obfuscatedExternalAccountId || null,
        obfuscatedExternalProfileId: data.obfuscatedExternalProfileId || null,
        purchaseCompletionTime: data.purchaseCompletionTime || null,
        regionCode: data.regionCode || null,
        isTestPurchase: !!data.testPurchaseContext,
        raw: {
          orderId: data.orderId || null,
          purchaseState: normalizedState,
          acknowledgementState: data.acknowledgementState || null,
          regionCode: data.regionCode || null,
          isTestPurchase: !!data.testPurchaseContext,
          productIds,
          purchaseOptionIds,
          consumptionStates,
        },
      };
    } catch (v2Error) {
      // Fallback to legacy purchases.products.get only if v2 returns 404/501 for legacy SKUs
      const status = v2Error?.code || v2Error?.response?.status;
      if ((status === 404 || status === 501) && productId) {
        try {
          const legacyRes = await playDeveloperApi.purchases.products.get({
            packageName,
            productId,
            token: purchaseToken,
          });
          const data = legacyRes.data || {};
          const mappedState = LEGACY_STATE_MAP[data.purchaseState] || 'PURCHASE_STATE_UNSPECIFIED';
          return {
            apiVersion: 'v1',
            packageName,
            orderId: data.orderId || null,
            purchaseState: mappedState,
            productIds: [productId],
            purchaseOptionIds: [],
            consumptionState: data.consumptionState === 1 ? 'CONSUMED' : 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
            acknowledgementState: data.acknowledgementState === 1 ? 'ACKNOWLEDGED' : 'YET_TO_BE_ACKNOWLEDGED',
            obfuscatedExternalAccountId: data.obfuscatedExternalAccountId || null,
            obfuscatedExternalProfileId: data.obfuscatedExternalProfileId || null,
            purchaseCompletionTime: data.purchaseTimeMillis ? new Date(Number(data.purchaseTimeMillis)).toISOString() : null,
            regionCode: data.regionCode || null,
            isTestPurchase: data.purchaseType === 0,
            raw: {
              orderId: data.orderId || null,
              purchaseState: mappedState,
              consumptionState: data.consumptionState,
              acknowledgementState: data.acknowledgementState,
              purchaseType: data.purchaseType,
              productId,
            },
          };
        } catch (legacyError) {
          console.error('[PlayBilling] Legacy verification also failed:', legacyError?.message);
          throw legacyError;
        }
      }
      console.error('[PlayBilling] Google Play v2 purchase verification failed:', v2Error?.message);
      throw v2Error;
    }
  }

  /**
   * Consumes a verified one-time purchase so the user can buy the coin pack again.
   */
  static async consumeProductPurchase(productId, purchaseToken) {
    if (!productId || !purchaseToken) {
      throw new Error('productId and purchaseToken are required to consume purchase');
    }

    const packageName = this.getPackageName();
    const playDeveloperApi = this.getPublisherClient();

    try {
      await playDeveloperApi.purchases.products.consume({
        packageName,
        productId,
        token: purchaseToken,
      });
      return { consumed: true, alreadyConsumed: false };
    } catch (error) {
      const status = error?.code || error?.response?.status;
      const msg = String(error?.response?.data?.error?.message || error?.message || '');
      if (status === 400 && /not owned|already consumed|invalid/i.test(msg)) {
        return { consumed: true, alreadyConsumed: true };
      }
      throw error;
    }
  }

  /**
   * Lists recently voided/refunded/charged-back purchases from Google Play.
   */
  static async listVoidedPurchases({ startTime, endTime, maxResults = 100, token } = {}) {
    const packageName = this.getPackageName();
    const playDeveloperApi = this.getPublisherClient();

    const params = {
      packageName,
      maxResults,
      type: 0, // One-time purchases
    };
    if (startTime) params.startTime = String(startTime);
    if (endTime) params.endTime = String(endTime);
    if (token) params.token = token;

    const response = await playDeveloperApi.purchases.voidedpurchases.list(params);
    return response.data || { voidedPurchases: [] };
  }

  /**
   * Validates incoming Google Cloud Pub/Sub RTDN push authorization when configured.
   */
  static async verifyPubSubPushAuth(req) {
    const expectedToken = process.env.GOOGLE_PLAY_RTDN_VERIFICATION_TOKEN;
    if (expectedToken) {
      const provided = req.query?.token || req.headers['x-rtdn-token'];
      if (provided !== expectedToken) {
        return { valid: false, reason: 'Invalid RTDN verification token' };
      }
    }

    const expectedAudience = process.env.GOOGLE_PLAY_RTDN_AUDIENCE;
    if (expectedAudience) {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return { valid: false, reason: 'Missing Pub/Sub OIDC Bearer token' };
      }
      const idToken = authHeader.slice(7).trim();
      try {
        const oauthClient = new google.auth.OAuth2();
        const ticket = await oauthClient.verifyIdToken({
          idToken,
          audience: expectedAudience,
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email_verified) {
          return { valid: false, reason: 'Unverified Pub/Sub push service account' };
        }
      } catch (err) {
        return { valid: false, reason: `OIDC token verification failed: ${err.message}` };
      }
    }

    return { valid: true };
  }

  /**
   * Parses a Google Cloud Pub/Sub RTDN message body into a structured event.
   */
  static parseRtdnNotification(body) {
    const message = body?.message;
    if (!message || !message.data) {
      return null;
    }

    const messageId = message.messageId || message.message_id || crypto.createHash('sha256').update(message.data).digest('hex');
    const decodedStr = Buffer.from(message.data, 'base64').toString('utf8');
    const payload = JSON.parse(decodedStr);

    const oneTime = payload.oneTimeProductNotification || null;
    const voided = payload.voidedPurchaseNotification || null;
    const testNotification = payload.testNotification || null;

    return {
      messageId: String(messageId),
      packageName: payload.packageName || null,
      eventTimeMillis: payload.eventTimeMillis || null,
      oneTimeProductNotification: oneTime
        ? {
            notificationType: oneTime.notificationType,
            eventName: ONE_TIME_NOTIFICATION_TYPES[oneTime.notificationType] || `ONE_TIME_UNKNOWN_${oneTime.notificationType}`,
            purchaseToken: oneTime.purchaseToken,
            sku: oneTime.sku,
          }
        : null,
      voidedPurchaseNotification: voided
        ? {
            eventName: 'VOIDED_PURCHASE',
            purchaseToken: voided.purchaseToken,
            orderId: voided.orderId,
            productType: voided.productType,
            refundType: voided.refundType,
          }
        : null,
      testNotification,
    };
  }
}

module.exports = PlayBillingService;
