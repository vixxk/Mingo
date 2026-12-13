const mongoose = require('mongoose');

const googlePlayPurchaseSchema = new mongoose.Schema(
  {
    purchaseToken: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    orderId: {
      type: String,
      default: null,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    packageId: {
      type: String,
      default: '',
    },
    productId: {
      type: String,
      required: true,
      index: true,
    },
    purchaseOptionId: {
      type: String,
      default: '',
    },
    coinsCredited: {
      type: Number,
      required: true,
      default: 0,
    },
    priceAmount: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    purchaseState: {
      type: String,
      enum: ['PURCHASED', 'PENDING', 'CANCELED', 'VOIDED', 'REFUNDED'],
      default: 'PENDING',
    },
    consumptionState: {
      type: String,
      enum: ['NOT_CONSUMED', 'CONSUMED', 'CONSUME_FAILED'],
      default: 'NOT_CONSUMED',
    },
    acknowledgementState: {
      type: String,
      default: '',
    },
    obfuscatedAccountId: {
      type: String,
      default: null,
    },
    isTestPurchase: {
      type: Boolean,
      default: false,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    refundTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    creditedAt: {
      type: Date,
      default: null,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    voidedAt: {
      type: Date,
      default: null,
    },
    rawResponseReference: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

googlePlayPurchaseSchema.index({ purchaseState: 1, consumptionState: 1 });

module.exports = mongoose.model('GooglePlayPurchase', googlePlayPurchaseSchema);

