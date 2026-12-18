const PayoutAccount = require('../models/PayoutAccount');
const PayoutRequest = require('../models/PayoutRequest');
const SystemSettings = require('../models/SystemSettings');
const Transaction = require('../models/transactionModel');
const Notification = require('../models/Notification');
const ApiResponse = require('../utils/apiResponse');
const AppError = require('../utils/appError');

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const IN_FLIGHT_STATUSES = ['pending', 'approved', 'on_hold'];

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * Computes the listener's total earnings reconciled directly against the
 * transaction ledger (same source as /listener/earnings-stats).
 */
async function computeTotalEarnings(userId) {
  const credits = await Transaction.find({
    userId,
    status: 'completed',
    $or: [
      { type: { $in: ['call_credit', 'gift_receive'] } },
      { type: 'admin_adjustment', 'metadata.balanceType': 'earnings' },
    ],
  }).select('amount').lean();

  let total = 0;
  for (const t of credits) {
    total += t.amount || 0;
  }
  return Math.max(0, Math.round(total * 100) / 100);
}

/**
 * Computes full withdrawal accounting from ledger + existing payout requests:
 * subtracts both in-flight (pending/approved/on_hold) and already-paid payouts.
 */
async function computePayoutAccounting(userId) {
  const [totalEarnings, settledOrActive] = await Promise.all([
    computeTotalEarnings(userId),
    PayoutRequest.find({
      listenerId: userId,
      status: { $in: [...IN_FLIGHT_STATUSES, 'paid'] },
    }).select('amount status').lean(),
  ]);

  let inFlightAmount = 0;
  let totalPaidAmount = 0;
  for (const r of settledOrActive) {
    const amt = Number(r.amount) || 0;
    if (r.status === 'paid') {
      totalPaidAmount += amt;
    } else if (IN_FLIGHT_STATUSES.includes(r.status)) {
      inFlightAmount += amt;
    }
  }

  inFlightAmount = Math.round(inFlightAmount * 100) / 100;
  totalPaidAmount = Math.round(totalPaidAmount * 100) / 100;
  const availableForPayout = Math.max(
    0,
    Math.round((totalEarnings - totalPaidAmount - inFlightAmount) * 100) / 100
  );

  return { totalEarnings, inFlightAmount, totalPaidAmount, availableForPayout };
}

/**
 * Validates & normalizes bank/customer fields shared across saveBankDetails and createRequest.
 */
function validateBankPayload(body = {}, fallback = null) {
  const customerName =
    clean(body.customerName) ||
    clean(body.accountHolderName) ||
    clean(fallback?.customerName) ||
    clean(body.bankName) ||
    clean(fallback?.bankName);
  const bankName = clean(body.bankName) || clean(fallback?.bankName) || '';
  const accountNumberRaw = clean(body.accountNumber) || clean(fallback?.accountNumber);
  const accountNumber = accountNumberRaw.replace(/\s+/g, '');
  const ifscCode = (clean(body.ifscCode) || clean(fallback?.ifscCode)).toUpperCase();
  const phoneRaw = clean(body.mobileNumber ?? body.phone) || clean(fallback?.phone);
  const phone = phoneRaw.replace(/[^0-9]/g, '').slice(-10);
  const panNumber = (clean(body.panNumber) || clean(fallback?.panNumber)).toUpperCase();

  if (!customerName || customerName.length < 2) {
    throw new AppError('Customer name is required', 400);
  }
  if (!accountNumber) {
    throw new AppError('Bank account number is required', 400);
  }
  if (accountNumber.length < 6 || accountNumber.length > 30 || !/^[0-9]+$/.test(accountNumber)) {
    throw new AppError('Bank account number must contain 6 to 30 numeric digits', 400);
  }
  if (!ifscCode || !IFSC_REGEX.test(ifscCode)) {
    throw new AppError('Please enter a valid IFSC code (e.g. HDFC0001234)', 400);
  }
  if (!phone || !/^[0-9]{10}$/.test(phone)) {
    throw new AppError('Please enter a valid 10-digit mobile number', 400);
  }
  if (panNumber && !PAN_REGEX.test(panNumber)) {
    throw new AppError('Please enter a valid PAN number (e.g. ABCDE1234F)', 400);
  }

  return { customerName, bankName, accountNumber, ifscCode, phone, panNumber };
}

/**
 * Serializes a PayoutRequest strictly for the listener side — never exposes admin-only internalNotes.
 */
function serializeListenerRequest(r) {
  const fallbackRejectMsg = r.status === 'rejected' && !r.listenerMessage ? (r.adminNotes || '') : '';
  return {
    _id: r._id,
    amount: r.amount,
    tdsRate: r.tdsRate || 0,
    tdsAmount: r.tdsAmount || 0,
    netAmount: r.netAmount || 0,
    status: r.status,
    customerName: r.customerName || r.paymentDetails?.accountHolderName || '',
    bankName: r.bankName || '',
    accountNumber: r.accountNumber || r.paymentDetails?.bankAccount || '',
    ifscCode: r.bankIfscCode || r.paymentDetails?.ifscCode || '',
    phone: r.phone || '',
    saveBankAccount: !!r.saveBankAccount,
    creditDaysMin: r.creditDaysMin || 7,
    creditDaysMax: r.creditDaysMax || 9,
    listenerMessage: r.listenerMessage || fallbackRejectMsg || '',
    transactionId: r.transactionId || '',
    amountVerified: !!r.amountVerified,
    createdAt: r.createdAt,
    processedAt: r.processedAt || null,
    paidAt: r.paidAt || null,
  };
}

class PayoutController {
  /**
   * GET /listener/payout/dashboard
   * Earnings visibility + saved bank details + payout eligibility + recent requests.
   */
  static async getDashboard(req, res, next) {
    try {
      const userId = req.user.id;

      const [accounting, settings, bankAccount, requests] = await Promise.all([
        computePayoutAccounting(userId),
        SystemSettings.getSettings(),
        PayoutAccount.findOne({ userId }).lean(),
        PayoutRequest.find({ listenerId: userId }).sort({ createdAt: -1 }).limit(10).lean(),
      ]);

      const minPayoutAmount = Math.max(3000, Number(settings.minWithdrawalLimit) || 3000);
      const tdsRate = Math.min(100, Math.max(0, settings.tdsRate ?? 10));
      const creditMin = Math.max(1, settings.payoutCreditDaysMin ?? 1);
      const creditMax = Math.max(creditMin, settings.payoutCreditDaysMax ?? 7);
      const hasPendingRequest = requests.some((r) => IN_FLIGHT_STATUSES.includes(r.status));

      return ApiResponse.success(res, {
        totalEarnings: accounting.totalEarnings,
        availableForPayout: accounting.availableForPayout,
        totalPaidAmount: accounting.totalPaidAmount,
        inFlightAmount: accounting.inFlightAmount,
        minPayoutAmount,
        tdsRate,
        creditTimeline: { min: creditMin, max: creditMax },
        hasPendingRequest,
        bankDetails: bankAccount
          ? {
              id: bankAccount._id,
              customerName: bankAccount.customerName || bankAccount.bankName || '',
              bankName: bankAccount.bankName || '',
              accountNumber: bankAccount.accountNumber || '',
              ifscCode: bankAccount.ifscCode || '',
              phone: bankAccount.phone || '',
              mobileNumber: bankAccount.phone || '',
              panNumber: bankAccount.panNumber || '',
              isComplete: !!bankAccount.isComplete,
            }
          : null,
        recentRequests: requests.map(serializeListenerRequest),
      }, 'Payout dashboard retrieved');
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /listener/payout/bank-details
   * Save (or update) the listener's saved bank account details.
   */
  static async saveBankDetails(req, res, next) {
    try {
      const userId = req.user.id;
      const validated = validateBankPayload(req.body);

      const account = await PayoutAccount.findOneAndUpdate(
        { userId },
        {
          customerName: validated.customerName,
          bankName: validated.bankName,
          accountNumber: validated.accountNumber,
          ifscCode: validated.ifscCode,
          phone: validated.phone,
          panNumber: validated.panNumber,
          isComplete: true,
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );

      return ApiResponse.success(res, {
        id: account._id,
        customerName: account.customerName || '',
        bankName: account.bankName || '',
        accountNumber: account.accountNumber,
        ifscCode: account.ifscCode,
        phone: account.phone,
        mobileNumber: account.phone,
        panNumber: account.panNumber || '',
        isComplete: true,
      }, 'Bank details saved successfully');
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /listener/payout/request
   * Submit a payout request directly with bank details (and optional Save Bank Account).
   */
  static async createRequest(req, res, next) {
    try {
      const userId = req.user.id;
      const { amount, saveBankAccount } = req.body;

      const parsedAmount = Math.round(Number(amount) * 100) / 100;
      if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
        throw new AppError('Please enter a valid withdrawal amount', 400);
      }

      const [savedAccount, settings, existing, accounting] = await Promise.all([
        PayoutAccount.findOne({ userId }).lean(),
        SystemSettings.getSettings(),
        PayoutRequest.findOne({ listenerId: userId, status: { $in: IN_FLIGHT_STATUSES } }),
        computePayoutAccounting(userId),
      ]);

      const bankData = validateBankPayload(req.body, savedAccount);

      const minPayoutAmount = Math.max(3000, Number(settings.minWithdrawalLimit) || 3000);
      if (parsedAmount < minPayoutAmount) {
        throw new AppError(`Minimum threshold amount is ₹${minPayoutAmount}`, 400);
      }

      if (existing) {
        throw new AppError('You already have a payout request under review. Please wait for it to be processed.', 400);
      }

      if (parsedAmount > accounting.availableForPayout) {
        throw new AppError(`You can only withdraw up to ₹${accounting.availableForPayout.toFixed(2)}`, 400);
      }

      const shouldSaveBank = Boolean(saveBankAccount);
      if (shouldSaveBank) {
        await PayoutAccount.findOneAndUpdate(
          { userId },
          {
            customerName: bankData.customerName,
            bankName: bankData.bankName,
            accountNumber: bankData.accountNumber,
            ifscCode: bankData.ifscCode,
            phone: bankData.phone,
            panNumber: bankData.panNumber,
            isComplete: true,
          },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        );
      }

      const tdsRate = Math.min(100, Math.max(0, settings.tdsRate ?? 10));
      const tdsAmount = Math.round(parsedAmount * (tdsRate / 100) * 100) / 100;
      const netAmount = Math.round((parsedAmount - tdsAmount) * 100) / 100;

      const creditMin = Math.max(1, settings.payoutCreditDaysMin ?? 1);
      const creditMax = Math.max(creditMin, settings.payoutCreditDaysMax ?? 7);

      const request = await PayoutRequest.create({
        listenerId: userId,
        amount: parsedAmount,
        diamonds: Math.floor(parsedAmount / (settings.diamondToInrRatio ?? 1)),
        totalEarningsSnapshot: accounting.totalEarnings,
        availableBalanceSnapshot: accounting.availableForPayout,
        tdsRate,
        tdsAmount,
        netAmount,
        creditDaysMin: creditMin,
        creditDaysMax: creditMax,
        customerName: bankData.customerName,
        bankName: bankData.bankName,
        accountNumber: bankData.accountNumber,
        bankIfscCode: bankData.ifscCode,
        phone: bankData.phone,
        panNumber: bankData.panNumber,
        saveBankAccount: shouldSaveBank,
        paymentDetails: {
          method: 'bank',
          bankAccount: bankData.accountNumber,
          ifscCode: bankData.ifscCode,
          accountHolderName: bankData.customerName,
        },
        status: 'pending',
      });

      // In-app & push notification
      try {
        const timelineText = creditMin === creditMax
          ? `within ${creditMin} working days`
          : `within ${creditMin}–${creditMax} working days`;
        const notifBody = `Your withdrawal request of ₹${parsedAmount} has been submitted. You will be notified once payment is completed (timeline: ${timelineText}).`;

        await Notification.create({
          recipient: userId,
          title: 'Payout Request Submitted',
          body: notifBody,
          type: 'payment',
          data: { type: 'payout', payoutId: request._id, status: 'pending', amount: parsedAmount },
        });
        const PushService = require('../services/pushService');
        await PushService.sendPushNotification(userId.toString(), {
          title: 'Payout Request Submitted',
          body: notifBody,
          data: { type: 'payout', payoutId: request._id.toString(), status: 'pending', amount: parsedAmount, url: '/payout-history' },
        });
        try {
          const { getIo } = require('../socket');
          const io = getIo();
          if (io) {
            io.to(`user_${userId.toString()}`).emit('payout_notification', {
              type: 'payout',
              title: 'Payout Request Submitted',
              body: notifBody,
              payoutId: request._id.toString(),
              status: 'pending',
              amount: parsedAmount,
              url: '/payout-history',
              timestamp: Date.now(),
            });
          }
        } catch (socketErr) {
          console.log('Socket payout submit notification skipped:', socketErr.message);
        }
      } catch (notifErr) {
        console.error('Failed to send payout submission notification:', notifErr.message);
      }

      return ApiResponse.created(res, serializeListenerRequest(request), 'Payout request submitted successfully');
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /listener/payout/requests
   * Full payout request history for the listener.
   */
  static async getRequests(req, res, next) {
    try {
      const { page = 1, limit = 20, status } = req.query;
      const filter = { listenerId: req.user.id };
      if (status && status !== 'all') {
        filter.status = status;
      }

      const [requests, total] = await Promise.all([
        PayoutRequest.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(parseInt(limit, 10))
          .lean(),
        PayoutRequest.countDocuments(filter),
      ]);

      return ApiResponse.success(res, {
        requests: requests.map(serializeListenerRequest),
        total,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
      }, 'Payout requests retrieved');
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /listener/payout/notifications
   * Recent payout-related in-app notifications.
   */
  static async getNotifications(req, res, next) {
    try {
      const { limit = 15 } = req.query;

      const notifications = await Notification.find({
        recipient: req.user.id,
        type: 'payment',
        'data.type': 'payout',
      })
        .sort({ createdAt: -1 })
        .limit(Math.min(parseInt(limit, 10) || 15, 50))
        .lean();

      return ApiResponse.success(res, {
        notifications: notifications.map((n) => ({
          _id: n._id,
          title: n.title,
          body: n.body,
          isRead: !!n.isRead,
          status: n.data?.status || null,
          payoutId: n.data?.payoutId || null,
          amount: n.data?.amount || null,
          transactionId: n.data?.transactionId || '',
          listenerMessage: n.data?.listenerMessage || '',
          createdAt: n.createdAt,
        })),
      }, 'Payout notifications retrieved');
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /listener/payout/notifications/read-all
   */
  static async markAllNotificationsRead(req, res, next) {
    try {
      const result = await Notification.updateMany(
        {
          recipient: req.user.id,
          type: 'payment',
          'data.type': 'payout',
          isRead: false,
        },
        { $set: { isRead: true } }
      );

      return ApiResponse.success(res, { updated: result.modifiedCount || 0 }, 'Payout notifications marked as read');
    } catch (err) {
      next(err);
    }
  }
}

PayoutController.computeTotalEarnings = computeTotalEarnings;

module.exports = PayoutController;
