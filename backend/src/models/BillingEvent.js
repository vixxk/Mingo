const mongoose = require('mongoose');

const billingEventSchema = new mongoose.Schema(
  {
    messageId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    notificationType: {
      type: Number,
      default: null,
    },
    eventName: {
      type: String,
      default: '',
    },
    purchaseToken: {
      type: String,
      default: null,
      index: true,
    },
    productId: {
      type: String,
      default: null,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    processingStatus: {
      type: String,
      enum: ['received', 'processed', 'ignored', 'failed'],
      default: 'received',
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('BillingEvent', billingEventSchema);

