const User = require('../models/userModel');
const Listener = require('../models/listenerModel');
const MemberReport = require('../models/MemberReport');
const ApiResponse = require('../utils/apiResponse');
const AppError = require('../utils/appError');
const BRAND = require('../config/brand');

class UserController {
  static async updateProfile(req, res, next) {
    try {
      const { name, username, gender, dob, language, avatarIndex, interests, billingAddress } = req.body;
      const { calculateAge } = require('../utils/ageHelper');
      const currentUser = await User.findById(req.user.id);
      if (!currentUser) throw new AppError('User not found', 404);

      const update = {};
      if (name !== undefined) update.name = name;
      if (gender !== undefined) update.gender = gender;
      if (language !== undefined) update.language = language;
      if (avatarIndex !== undefined) update.avatarIndex = avatarIndex;
      if (interests !== undefined) update.interests = interests;
      if (billingAddress !== undefined) update.billingAddress = billingAddress;

      if (dob !== undefined) {
        if (currentUser.role === 'LISTENER' && currentUser.dob) {
          const existingDobStr = new Date(currentUser.dob).toISOString().split('T')[0];
          const newDobStr = new Date(dob).toISOString().split('T')[0];
          if (existingDobStr !== newDobStr) {
            throw new AppError('Date of Birth cannot be changed after registration for listeners', 400);
          }
        }
        if (!dob) {
          throw new AppError('Date of Birth is required for 18+ verification', 400);
        }
        const age = calculateAge(dob);
        if (age === null || age < 18) {
          throw new AppError(`You must be at least 18 years old to join ${BRAND.name}`, 400);
          // TukTuk: throw new AppError('You must be at least 18 years old to join TukTuk', 400);
        }
        update.dob = new Date(dob);
      }

      // Handle username update with uniqueness check
      if (username !== undefined) {
        const normalizedUsername = username.toLowerCase().replace(/\s/g, '');
        const existing = await User.findOne({ 
          username: normalizedUsername, 
          _id: { $ne: req.user.id } 
        });
        if (existing) {
          throw new AppError('Username already taken', 400);
        }
        update.username = normalizedUsername;
      }

      const user = await User.findByIdAndUpdate(req.user.id, update, { new: true });
      if (!user) throw new AppError('User not found', 404);

      // If user is a listener, sync the displayName if name was updated
      if (user.role === 'LISTENER' && name !== undefined) {
        await Listener.findOneAndUpdate(
          { userId: user._id },
          { displayName: name }
        );
      }

      return ApiResponse.success(res, {
        id: user._id,
        name: user.name,
        username: user.username,
        phone: user.phone,
        role: user.role,
        gender: user.gender,
        dob: user.dob,
        age: calculateAge(user.dob),
        language: user.language,
        avatarIndex: user.avatarIndex,
        coins: user.coins,
        interests: user.interests,
        billingAddress: user.billingAddress,
      }, 'Profile updated');
    } catch (err) {
      next(err);
    }
  }

  static async updatePushToken(req, res, next) {
    try {
      const { pushToken } = req.body;

      // If pushToken is null, empty, or 'null'/'undefined' string, clear it
      const isClearRequest = !pushToken || pushToken === 'null' || pushToken === 'undefined' || String(pushToken).trim() === '';

      if (isClearRequest) {
        const user = await User.findByIdAndUpdate(
          req.user.id,
          { pushToken: null },
          { new: true }
        );
        if (!user) throw new AppError('User not found', 404);
        console.log(`[PushToken] Cleared push token for user ${req.user.id} (${user.name})`);
        return ApiResponse.success(res, { pushToken: null }, 'Push token cleared');
      }

      // Reject mock/invalid tokens
      const invalidTokens = ['expo-go-mock-token', 'mock-token', 'test-token'];
      if (invalidTokens.includes(pushToken) || pushToken.length < 10) {
        console.log(`[PushToken] Rejected invalid/mock token for user ${req.user.id}: ${pushToken}`);
        return ApiResponse.success(res, { pushToken: null }, 'Invalid push token rejected');
      }

      // Clear this push token from all other users to prevent multiple routing issues on shared devices
      await User.updateMany(
        { _id: { $ne: req.user.id }, pushToken },
        { $set: { pushToken: null } }
      );

      const user = await User.findByIdAndUpdate(
        req.user.id,
        { pushToken },
        { new: true }
      );
      if (!user) throw new AppError('User not found', 404);

      console.log(`[PushToken] Updated token for user ${req.user.id} (${user.name}): ${pushToken.substring(0, 30)}...`);
      return ApiResponse.success(res, { pushToken: user.pushToken }, 'Push token updated');
    } catch (err) {
      next(err);
    }
  }

  static async applyAsListener(req, res, next) {
    try {
      const {
        displayName,
        bio,
        audioEnabled,
        videoEnabled,
        introAudioUrl,
        documents,
        legalDisclaimerAccepted,
      } = req.body;

      const DOC_LABELS = {
        aadhar: 'Aadhar Card',
        pan: 'PAN Card',
        voter: 'Voter Card',
      };

      const normalizedDocs = [];
      if (Array.isArray(documents)) {
        const seenTypes = new Set();
        for (const doc of documents) {
          if (!doc || typeof doc !== 'object') continue;
          const docType = String(doc.docType || '').toLowerCase().trim();
          const fileUrl = typeof doc.fileUrl === 'string' ? doc.fileUrl.trim() : '';
          if (!DOC_LABELS[docType] || !fileUrl || seenTypes.has(docType)) continue;
          seenTypes.add(docType);
          normalizedDocs.push({
            docType,
            label: DOC_LABELS[docType],
            fileName: String(doc.fileName || `${docType}`).trim(),
            fileUrl,
            fileType: String(doc.fileType || 'application/octet-stream').trim(),
            size: Number(doc.size) || 0,
            uploadedBy: 'Applicant',
            uploadedAt: new Date(),
          });
        }
      }

      const hasAadhar = normalizedDocs.some((d) => d.docType === 'aadhar');
      const hasPan = normalizedDocs.some((d) => d.docType === 'pan');
      if (!hasAadhar || !hasPan) {
        throw new AppError('Aadhar Card and PAN Card documents are required', 400);
      }

      if (legalDisclaimerAccepted !== true) {
        throw new AppError('You must confirm legal responsibility for the uploaded documents before submitting', 400);
      }

      const existing = await Listener.findOne({ userId: req.user.id });
      if (existing) {
        if (existing.status === 'approved') {
          throw new AppError('You are already an approved listener', 409);
        }
        if (existing.status === 'pending') {
          throw new AppError('Your application is already pending review', 409);
        }
        existing.status = 'pending';
        existing.displayName = displayName || req.user.name;
        existing.bio = bio || '';
        existing.audioEnabled = audioEnabled !== false;
        existing.videoEnabled = videoEnabled === true;
        if (introAudioUrl) {
          existing.introAudioUrl = introAudioUrl;
        }
        const preservedAdminDocs = (existing.documents || []).filter(
          (d) => !DOC_LABELS[d.docType] && d.uploadedBy !== 'Applicant'
        );
        existing.documents = [...preservedAdminDocs, ...normalizedDocs];
        existing.legalDisclaimerAccepted = true;
        existing.legalDisclaimerAcceptedAt = new Date();
        existing.submittedAt = new Date();
        existing.rejectionReason = '';
        await existing.save();
        return ApiResponse.success(res, existing, 'Application resubmitted');
      }

      if (!introAudioUrl) {
        throw new AppError('Introductory audio is required to become a listener', 400);
      }

      const listener = await Listener.create({
        userId: req.user.id,
        displayName: displayName || req.user.name,
        bio: bio || '',
        audioEnabled: audioEnabled !== false,
        videoEnabled: videoEnabled === true,
        introAudioUrl,
        documents: normalizedDocs,
        legalDisclaimerAccepted: true,
        legalDisclaimerAcceptedAt: new Date(),
        submittedAt: new Date(),
        rejectionReason: '',
        status: 'pending',
      });

      return ApiResponse.created(res, listener, 'Listener application submitted');
    } catch (err) {
      next(err);
    }
  }

  static async getUploadUrl(req, res, next) {
    try {
      const { fileType, extension, folder } = req.body;
      if (!fileType || !extension) {
        throw new AppError('File type and extension are required', 400);
      }
      const allowedFolders = new Set(['listener_intros', 'listener_documents']);
      const targetFolder = allowedFolders.has(folder) ? folder : 'listener_intros';
      const safeExt = String(extension).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      const { generateUploadUrl } = require('../utils/s3');
      const { uploadUrl, fileUrl } = await generateUploadUrl(fileType, safeExt, targetFolder);

      return ApiResponse.success(res, { uploadUrl, fileUrl }, 'Upload URL generated');
    } catch (err) {
      next(err);
    }
  }

  static async toggleFavourite(req, res, next) {
    try {
      const { listenerId } = req.body;
      if (!listenerId) throw new AppError('Listener ID is required', 400);

      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);

      // Normalize to strings for comparison so this works regardless of whether
      // stored entries are ObjectIds or strings (and across Mongoose versions).
      const idStr = String(listenerId);
      const exists = user.favouriteListeners.some(f => String(f) === idStr);

      if (!exists) {
        user.favouriteListeners.push(listenerId);
      } else {
        // Remove every matching entry so stale duplicates can never stick around.
        user.favouriteListeners = user.favouriteListeners.filter(f => String(f) !== idStr);
      }
      await user.save();

      return ApiResponse.success(res, {
        favouriteListeners: user.favouriteListeners,
        isFavourite: !exists,
      }, !exists ? 'Added to favourites' : 'Removed from favourites');
    } catch (err) {
      next(err);
    }
  }

  static async getFavourites(req, res, next) {
    try {
      const user = await User.findById(req.user.id).populate({
        path: 'favouriteListeners',
        select: 'name username avatarIndex gender',
      });
      if (!user) throw new AppError('User not found', 404);

      return ApiResponse.success(res, user.favouriteListeners, 'Favourites retrieved');
    } catch (err) {
      next(err);
    }
  }

  // ─── Report User / Listener ─────────────────────────────────
  static async submitReport(req, res, next) {
    try {
      const { reportedUserId, category, message, reportType, sessionId } = req.body;
      if (!message || !message.trim()) {
        throw new AppError('Report message is required', 400);
      }

      const reportData = {
        reporter: req.user.id,
        reporterRole: req.user.role === 'LISTENER' ? 'listener' : 'user',
        message: message.trim(),
        category: category || 'other',
        reportType: reportType || 'general',
      };

      if (reportedUserId) {
        reportData.reportedUser = reportedUserId;
      }
      if (sessionId) {
        reportData.sessionId = sessionId;
      }

      const report = await MemberReport.create(reportData);

      return ApiResponse.created(res, report, 'Report submitted successfully');
    } catch (err) {
      next(err);
    }
  }

  // ─── Block / Unblock User ──────────────────────────────────
  static async blockUser(req, res, next) {
    try {
      const { targetUserId } = req.body;
      if (!targetUserId) {
        throw new AppError('Target user ID is required', 400);
      }

      if (targetUserId === req.user.id) {
        throw new AppError('You cannot block yourself', 400);
      }

      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);

      // Check if already blocked
      if (user.blockedUsers.includes(targetUserId)) {
        return ApiResponse.success(res, { blockedUsers: user.blockedUsers }, 'User is already blocked');
      }

      user.blockedUsers.push(targetUserId);
      await user.save();

      return ApiResponse.success(res, { blockedUsers: user.blockedUsers }, 'User blocked successfully');
    } catch (err) {
      next(err);
    }
  }

  static async unblockUser(req, res, next) {
    try {
      const { targetUserId } = req.body;
      if (!targetUserId) {
        throw new AppError('Target user ID is required', 400);
      }

      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);

      const idx = user.blockedUsers.indexOf(targetUserId);
      if (idx === -1) {
        return ApiResponse.success(res, { blockedUsers: user.blockedUsers }, 'User is not blocked');
      }

      user.blockedUsers.splice(idx, 1);
      await user.save();

      return ApiResponse.success(res, { blockedUsers: user.blockedUsers }, 'User unblocked successfully');
    } catch (err) {
      next(err);
    }
  }

  static async getBlockedUsers(req, res, next) {
    try {
      const user = await User.findById(req.user.id).populate({
        path: 'blockedUsers',
        select: 'name username avatarIndex gender',
      });
      if (!user) throw new AppError('User not found', 404);

      return ApiResponse.success(res, user.blockedUsers, 'Blocked users retrieved');
    } catch (err) {
      next(err);
    }
  }

  // ─── Delete Account (Self) ─────────────────────────────────
  static async deleteAccount(req, res, next) {
    try {
      const { reason } = req.body;

      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);

      // Soft delete — anonymize user & disable access
      user.isDeleted = true;
      user.deletedAt = new Date();
      user.deletionReason = reason || '';
      user.pushToken = null;
      user.isBanned = false;
      user.favouriteListeners = [];
      await user.save();

      // If user is a listener, deactivate & set offline
      const listener = await Listener.findOne({ userId: user._id });
      if (listener) {
        listener.isOnline = false;
        listener.isBusy = false;
        listener.busySince = null;
        listener.status = 'rejected';
        await listener.save();
      }

      // Remove this user from all other users' favourite lists
      await User.updateMany(
        { favouriteListeners: user._id },
        { $pull: { favouriteListeners: user._id } }
      );

      // Presence Service disconnect sync if active
      try {
        const PresenceService = require('../services/presenceService');
        await PresenceService.goOffline(user._id);
      } catch (presenceErr) {
        console.warn('[Account Deletion] Presence offline warning:', presenceErr.message);
      }

      // Notify active sockets for this user and terminate active connections
      const io = req.app.get('io');
      if (io) {
        const room = `user_${user._id.toString()}`;
        io.to(room).emit('account_deleted', {
          message: 'Your account has been deleted.',
        });
        const timer = setTimeout(() => {
          io.in(room).disconnectSockets(true);
        }, 150);
        if (timer.unref) timer.unref();
      }

      // Log activity
      const ActivityLog = require('../models/ActivityLog');
      await ActivityLog.create({
        user: user.name,
        action: `User ${user.name} (@${user.username}) deleted their account. Reason: ${reason || 'Not specified'}`,
        type: 'user',
        icon: 'person-remove',
        color: '#EF4444',
      });

      return ApiResponse.success(res, null, 'Account deleted successfully');
    } catch (err) {
      next(err);
    }
  }

  static async switchRole(req, res, next) {
    try {
      const user = await User.findById(req.user.id);
      if (!user) throw new AppError('User not found', 404);

      if (user.role === 'LISTENER') {
        user.role = 'USER';
        await user.save();

        // Make listener offline across DB, Redis, SSE, and Socket events
        const PresenceService = require('../services/presenceService');
        await PresenceService.goOffline(user._id);

        return ApiResponse.success(res, {
          id: user._id,
          name: user.name,
          username: user.username,
          phone: user.phone,
          role: user.role,
          gender: user.gender,
          language: user.language,
          avatarIndex: user.avatarIndex,
          coins: user.coins,
          interests: user.interests,
        }, 'Role switched to USER successfully');
      } else if (user.role === 'USER') {
        const listener = await Listener.findOne({ userId: user._id });
        if (!listener || listener.status !== 'approved') {
          throw new AppError('You must be an approved listener to switch to listener role', 400);
        }

        user.role = 'LISTENER';
        await user.save();

        return ApiResponse.success(res, {
          id: user._id,
          name: user.name,
          username: user.username,
          phone: user.phone,
          role: user.role,
          gender: user.gender,
          language: user.language,
          avatarIndex: user.avatarIndex,
          coins: user.coins,
          interests: user.interests,
        }, 'Role switched to LISTENER successfully');
      } else {
        throw new AppError('Only USER and LISTENER roles can switch', 400);
      }
    } catch (err) {
      next(err);
    }
  }
}

module.exports = UserController;
