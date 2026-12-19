const mongoose = require('mongoose');

const DEFAULT_SAMPLE_PROFILES = [
  {
    name: 'Riya',
    category: 'Bengali',
    languages: ['Bengali', 'Hindi'],
    gender: 'Female',
    avatarIndex: 2,
    hookline: 'Always here for warm Bengali & Hindi talks',
    bio: 'Passionate listener from Kolkata who loves meaningful late-evening conversations, music, and helping you unwind.',
    expertiseTags: ['Friendly Chat', 'Music', 'Life Advice'],
    rating: 4.8,
    totalSessions: 64,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: true,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#EC4899', '#8B5CF6'],
  },
  {
    name: 'Madhurima',
    category: 'Bengali',
    languages: ['Bengali', 'English'],
    gender: 'Female',
    avatarIndex: 5,
    hookline: 'Friendly listener for relaxed evening chats',
    bio: 'Love books, coffee, and genuine conversations. Call anytime you want a kind and attentive listener.',
    expertiseTags: ['Books', 'Heart-to-Heart', 'Stress Relief'],
    rating: 4.7,
    totalSessions: 51,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: false,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#8B5CF6', '#3B82F6'],
  },
  {
    name: 'Pooja',
    category: 'Hindi',
    languages: ['Hindi', 'English'],
    gender: 'Female',
    avatarIndex: 8,
    hookline: 'Share anything openly — zero judgment',
    bio: 'Here to listen patiently to whatever is on your mind in Hindi or English. Let us make today lighter.',
    expertiseTags: ['Relationships', 'Friendly Chat', 'Motivation'],
    rating: 4.9,
    totalSessions: 82,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: true,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#F43F5E', '#A855F7'],
  },
  {
    name: 'Anjali',
    category: 'Hindi',
    languages: ['Hindi'],
    gender: 'Female',
    avatarIndex: 12,
    hookline: 'Good vibes, patient listening, real support',
    bio: 'Cheerful and empathetic listener who enjoys light-hearted chats, travel stories, and everyday motivation.',
    expertiseTags: ['Travel', 'Daily Life', 'Positivity'],
    rating: 4.7,
    totalSessions: 48,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: false,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#3B82F6', '#06B6D4'],
  },
  {
    name: 'Grace',
    category: 'Christian',
    languages: ['English', 'Hindi'],
    gender: 'Female',
    avatarIndex: 15,
    hookline: 'Calm heart-to-heart conversations anytime',
    bio: 'From Goa — warm, patient, and always ready for thoughtful conversations about life, career, and peace of mind.',
    expertiseTags: ['Calm Talks', 'Career', 'Friendship'],
    rating: 4.9,
    totalSessions: 73,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: true,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#A855F7', '#6366F1'],
  },
  {
    name: 'Natalia',
    category: 'Christian',
    languages: ['English', 'Hindi'],
    gender: 'Female',
    avatarIndex: 19,
    hookline: 'Friendly ear for late-night thoughts',
    bio: 'Music lover and easygoing conversationalist. Ring me whenever you need someone warm to talk to.',
    expertiseTags: ['Music', 'Late Night', 'Listening'],
    rating: 4.8,
    totalSessions: 59,
    audioEnabled: true,
    videoEnabled: true,
    chatEnabled: true,
    bestChoice: false,
    isVerified: true,
    isEnabled: true,
    ringDurationSeconds: 20,
    gradientColors: ['#10B981', '#3B82F6'],
  },
];

const sampleListenerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    category: {
      type: String,
      enum: ['Bengali', 'Hindi', 'Christian', 'Other'],
      default: 'Hindi',
    },
    languages: {
      type: [String],
      default: ['Hindi'],
    },
    gender: {
      type: String,
      enum: ['Female', 'Male'],
      default: 'Female',
    },
    avatarIndex: {
      type: Number,
      default: 0,
      min: 0,
      max: 49,
    },
    hookline: {
      type: String,
      default: '',
      maxlength: 120,
    },
    bio: {
      type: String,
      default: '',
      maxlength: 500,
    },
    expertiseTags: {
      type: [String],
      default: ['Friendly Chat'],
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    totalSessions: {
      type: Number,
      default: 40,
      min: 0,
    },
    audioEnabled: {
      type: Boolean,
      default: true,
    },
    videoEnabled: {
      type: Boolean,
      default: true,
    },
    chatEnabled: {
      type: Boolean,
      default: true,
    },
    bestChoice: {
      type: Boolean,
      default: false,
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    ringDurationSeconds: {
      type: Number,
      default: 20,
      min: 5,
      max: 45,
    },
    gradientColors: {
      type: [String],
      default: ['#3B82F6', '#8B5CF6'],
    },
  },
  {
    timestamps: true,
  }
);

sampleListenerSchema.index({ isEnabled: 1 });
sampleListenerSchema.index({ category: 1 });

sampleListenerSchema.statics.DEFAULT_SAMPLE_PROFILES = DEFAULT_SAMPLE_PROFILES;

sampleListenerSchema.statics.ensureSeeded = async function (settingsDoc = null) {
  const SystemSettings = require('./SystemSettings');
  const settings = settingsDoc || (await SystemSettings.getSettings());
  let seeded = false;
  if (!settings.sampleListenersSeeded) {
    const existingCount = await this.countDocuments();
    if (existingCount === 0) {
      await this.insertMany(DEFAULT_SAMPLE_PROFILES);
      seeded = true;
    }
    settings.sampleListenersSeeded = true;
    await settings.save();
  }
  if (!settings.sampleChatEnabledV1Migrated) {
    await this.updateMany({}, { $set: { chatEnabled: true } });
    settings.sampleChatEnabledV1Migrated = true;
    await settings.save();
  }
  if (!settings.sampleFirstNamesV1Migrated) {
    const allSamples = await this.find({}).select('_id name').lean();
    const ops = [];
    for (const s of allSamples) {
      const trimmed = String(s.name || '').trim();
      const firstName = trimmed.split(/\s+/)[0];
      if (firstName && firstName !== s.name) {
        ops.push({
          updateOne: {
            filter: { _id: s._id },
            update: { $set: { name: firstName } },
          },
        });
      }
    }
    if (ops.length > 0) {
      await this.bulkWrite(ops);
    }
    settings.sampleFirstNamesV1Migrated = true;
    await settings.save();
  }
  return seeded;
};

module.exports = mongoose.model('SampleListener', sampleListenerSchema);

