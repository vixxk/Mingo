const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 50,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },

    role: {
      type: String,
      enum: ['USER', 'LISTENER', 'ADMIN', 'SUPPORT_ADMIN', 'FINANCE_ADMIN', 'MODERATOR_ADMIN'],
      default: 'USER',
    },

    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other'],
      default: null,
    },
    dob: {
      type: Date,
      default: null,
    },
    language: {
      type: String,
      default: 'English',
    },
    avatarIndex: {
      type: Number,
      default: 0,
    },
    coins: {
      type: Number,
      default: 0,
      min: 0,
    },
    interests: [{
      type: String,
    }],
    isBanned: {
      type: Boolean,
      default: false,
    },
    isFirstSignup: {
      type: Boolean,
      default: true,
    },
    signupTimestamp: {
      type: Date,
      default: null,
    },
    favouriteListeners: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    pushToken: {
      type: String,
      default: null,
    },
    appOpens: {
      type: Number,
      default: 0,
    },
    totalTimeSpent: {
      type: Number,
      default: 0,
    },
    blockedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletionReason: {
      type: String,
      default: '',
    },
    billingAddress: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    // ── Chat safety: anti-abuse escalation ───────────────────
    abuseViolations: {
      type: Number,
      default: 0,
      min: 0,
    },
    abuseLockedUntil: {
      type: Date,
      default: null,
    },
    // Deterministic obfuscated account identifier sent to Google Play Billing
    billingAccountId: {
      type: String,
      default: null,
      index: true,
    },
    // ── Admin OTP Overwrite (skip sending SMS OTP; match admin-set code) ──
    otpOverrideEnabled: {
      type: Boolean,
      default: false,
    },
    adminOtpCode: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);


userSchema.index({ role: 1 });
userSchema.index({ isBanned: 1 });
userSchema.index({ isDeleted: 1 });
userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false }
  }
);
userSchema.index(
  { username: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false }
  }
);

userSchema.statics.findByPhone = async function (phone, includeDeleted = false) {
  if (!includeDeleted) {
    return this.findOne({ phone, isDeleted: { $ne: true } }).sort({ createdAt: -1 });
  }
  const activeUser = await this.findOne({ phone, isDeleted: { $ne: true } }).sort({ createdAt: -1 });
  if (activeUser) return activeUser;
  return this.findOne({ phone }).sort({ createdAt: -1 });
};

userSchema.statics.exists = async function (username, phone) {
  const query = [];
  if (username) query.push({ username, isDeleted: { $ne: true } });
  if (phone) query.push({ phone, isDeleted: { $ne: true } });
  
  if (query.length === 0) return false;

  const user = await this.findOne({
    $or: query,
  }).lean();
  return !!user;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
