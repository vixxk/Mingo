const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const { redis, REDIS_KEYS } = require('../config/redis');
const Session = require('../models/sessionModel');
const User = require('../models/userModel');
const Listener = require('../models/listenerModel');
const Transaction = require('../models/transactionModel');
const MatchingService = require('./matchingService');
const PresenceService = require('./presenceService');
const { getAgoraCredentials, buildAgoraRtcToken } = require('../utils/agoraToken');
const { getAvatarUrl } = require('../utils/avatars');
const AppError = require('../utils/appError');
const ActivityLog = require('../models/ActivityLog');
const PushService = require('./pushService');
const BRAND = require('../config/brand');

/**
 * Builds the Agora call payload for a session, or an empty object when the
 * session is a chat session or Agora is not configured yet. Both audio and
 * video calls run on Agora now (Zego has been fully removed). Returning an
 * empty payload lets the app keep working (call falls back to a clear
 * 'cannot connect' message) until AGORA_APP_ID/AGORA_APP_CERTIFICATE are set.
 */
function getAgoraCallPayload(roomId, callType) {
  if (callType === 'chat') return {};
  const payload = {};

  try {
    const { appId } = getAgoraCredentials();
    const token = buildAgoraRtcToken(roomId);
    payload.agoraAppId = appId;
    payload.agoraToken = token;
    payload.agoraChannel = roomId;
  } catch (e) {
    console.log('[CallService] Agora credentials unavailable:', e.message);
  }

  return payload;
}

class CallService {
    // Expose as a static so external modules (e.g. socket.js) can call
    // CallService.getAgoraCallPayload(...) without importing the bare function.
    static getAgoraCallPayload = getAgoraCallPayload;

    static async incrementListenerCounters(listenerId, callType) {
    if (!listenerId) return;
    const Listener = require('../models/listenerModel');
    const listener = await Listener.findOne({ userId: listenerId });
    if (listener) {
      if (callType === 'audio') {
        listener.audioCalls += 1;
        listener.todayAudioCalls += 1;
      } else {
        listener.videoCalls += 1;
        listener.todayVideoCalls += 1;
      }
      listener.totalSessions += 1;
      await listener.save();
    }
  }

    static async startCall(userId, listenerId = null, callType = 'audio') {
    const userIdStr = userId.toString();

    const user = await User.findById(userId);
    if (!user || user.isDeleted) {
      throw new AppError(user?.isDeleted ? 'Your account has been deleted.' : 'User not found', 401);
    }
    if (user.isBanned) throw new AppError('Your account is suspended', 403);

    // Minimum 1 minute cost: audio=10 coins/min, video=40 coins/min
    const minCoins = callType === 'video' ? 40 : 10;
    if (user.coins < minCoins) {
      PushService.sendPushNotification(userIdStr, {
        title: 'Recharge to start your call',
        body: `You need at least ${minCoins} coins to start a ${callType} call.`,
        data: { type: 'insufficient_balance', reason: 'call_start', callType },
      }).catch(err => console.error('[CallService] Insufficient-balance push failed:', err.message));
      throw new AppError('Insufficient coins. Please recharge.', 402);
    }

    // Check if the user is already in an active call session
    const existingUserSession = await Session.findOne({
      $or: [
        { userId: userIdStr },
        { listenerId: userIdStr }
      ],
      status: 'active'
    });
    if (existingUserSession) {
      if (!existingUserSession.isAccepted && !existingUserSession.connectedAt && !existingUserSession.lastDeductionTime) {
        console.log(`[CallService.startCall] Cancelling stale unaccepted session ${existingUserSession._id}`);
        existingUserSession.status = 'cancelled';
        existingUserSession.endTime = new Date();
        await existingUserSession.save();
      } else {
        throw new AppError('You are already in an active session', 400);
      }
    }

    let matchedListenerId = listenerId;

    if (!matchedListenerId) {
      const match = await MatchingService.findMatch(userIdStr);
      matchedListenerId = match.listenerId;
    }

    const listenerIdStr = matchedListenerId.toString();

    const listenerProfile = await Listener.findOne({ userId: listenerIdStr });
    if (!listenerProfile) {
      const SampleListener = require('../models/SampleListener');
      const SystemSettings = require('../models/SystemSettings');
      const systemSettings = await SystemSettings.getSettings().catch(() => null);
      if (!systemSettings || systemSettings.sampleListenersEnabled !== false) {
        const sample = await SampleListener.findOne({ _id: listenerIdStr, isEnabled: true }).lean().catch(() => null);
        if (sample) {
          const SampleBusyService = require('./sampleBusyService');
          const enabledSamples = await SampleListener.find({ isEnabled: true }).select('_id').lean().catch(() => [sample]);
          const busyState = SampleBusyService.getBusyStatus(sample._id.toString(), enabledSamples);
          if (busyState.isBusy) {
            throw new AppError('Listener is currently busy on another call', 400);
          }
          const sampleAllowed =
            (callType === 'audio' && sample.audioEnabled !== false) ||
            (callType === 'video' && sample.videoEnabled === true);
          if (!sampleAllowed) {
            throw new AppError(`Listener does not support ${callType} calls`, 400);
          }
          const sessionId = `sample_${sample._id.toString()}_${Date.now()}`;
          const roomId = `sample_room_${sample._id.toString()}_${Date.now()}`;
          return {
            sessionId,
            roomId,
            callType,
            listenerId: sample._id.toString(),
            listenerName: sample.name,
            listenerUsername: sample.name.toLowerCase().replace(/[^a-z0-9]+/g, ''),
            listenerAvatarIndex: sample.avatarIndex || 0,
            listenerGender: sample.gender || 'Female',
            listenerRating: sample.rating || 4.8,
            isSample: true,
            ringDurationSeconds: sample.ringDurationSeconds || 20,
            startTime: new Date(),
          };
        }
      }
    }
    if (!listenerProfile || listenerProfile.status !== 'approved' || !listenerProfile.isOnline) {
      throw new AppError('Listener is offline', 400);
    }

    const typeAllowed =
      (callType === 'audio' && listenerProfile.audioEnabled !== false) ||
      (callType === 'video' && listenerProfile.videoEnabled === true) ||
      (callType === 'chat' && listenerProfile.chatEnabled !== false);
    if (!typeAllowed) {
      throw new AppError(`Listener does not support ${callType} calls`, 400);
    }

    if (listenerProfile.isBusy) {
      const existingSession = await Session.findOne({
        $or: [
          { userId: listenerIdStr },
          { listenerId: listenerIdStr }
        ],
        status: 'active'
      });
      if (!existingSession) {
        await Listener.findOneAndUpdate({ userId: listenerIdStr }, { isBusy: false, busySince: null });
        listenerProfile.isBusy = false;
        listenerProfile.busySince = null;
      } else if (existingSession.lastDeductionTime || existingSession.isAccepted) {
        throw new AppError('Listener is currently unavailable', 409);
      } else {
        const sessionAge = Date.now() - new Date(existingSession.startTime || existingSession.createdAt).getTime();
        if (sessionAge > 45000) {
          existingSession.status = 'cancelled';
          existingSession.endTime = new Date();
          await existingSession.save();
          await Listener.findOneAndUpdate({ userId: listenerIdStr }, { isBusy: false, busySince: null });
          listenerProfile.isBusy = false;
          listenerProfile.busySince = null;
        } else {
          throw new AppError('Listener is currently unavailable', 409);
        }
      }
    }

    let acquired = await redis.set(
      REDIS_KEYS.LOCK(listenerIdStr),
      userIdStr,
      'NX',
      'EX',
      20
    );

    if (acquired !== 'OK') {
      const currentLockHolder = await redis.get(REDIS_KEYS.LOCK(listenerIdStr));
      if (currentLockHolder === userIdStr) {
        acquired = 'OK';
      } else {
        const activeLockSession = await Session.findOne({
          $or: [
            { userId: listenerIdStr },
            { listenerId: listenerIdStr }
          ],
          status: 'active'
        });
        if (!activeLockSession) {
          await redis.set(REDIS_KEYS.LOCK(listenerIdStr), userIdStr, 'EX', 20);
          acquired = 'OK';
        }
      }
    }

    if (acquired !== 'OK') {
      throw new AppError('Listener is currently unavailable', 409);
    }
    matchedListenerId = listenerIdStr;

    try {
      // Check if the selected listener is already in an active call session
      const existingListenerSession = await Session.findOne({
        $or: [
          { userId: listenerIdStr },
          { listenerId: listenerIdStr }
        ],
        status: 'active'
      });
      if (existingListenerSession) {
        if (!existingListenerSession.lastDeductionTime && !existingListenerSession.isAccepted) {
          const sessionAge = Date.now() - new Date(existingListenerSession.startTime || existingListenerSession.createdAt).getTime();
          if (sessionAge > 45000) {
            existingListenerSession.status = 'cancelled';
            existingListenerSession.endTime = new Date();
            await existingListenerSession.save();
            await Listener.findOneAndUpdate({ userId: listenerIdStr }, { isBusy: false, busySince: null });
          } else {
            throw new AppError('Listener is currently busy in another call', 400);
          }
        } else {
          throw new AppError('Listener is currently busy in another call', 400);
        }
      }

      const roomId = `call_${uuidv4()}`;

      // Agora credentials are minted per request for both audio and video calls
      // so both participants get a fresh token for the same channel.
      const agoraPayload = getAgoraCallPayload(roomId, callType);

      const session = await Session.create({
        userId,
        listenerId: matchedListenerId,
        roomId,
        callType,
      });

      // Mark listener as busy in DB
      const now = new Date();
      await Listener.findOneAndUpdate({ userId: matchedListenerId }, { isBusy: true, busySince: now });

      try {
        const { getIo } = require('../socket');
        getIo().emit('listener_status_changed', { userId: matchedListenerId, isOnline: true, isBusy: true, busySince: now });
        const sseService = require('./sseService');
        sseService.broadcastListenerStatus(matchedListenerId, true, true, now);
      } catch (e) {
        console.log('Socket or SSE error emitting status changed', e.message);
      }

      await redis.srem(REDIS_KEYS.LISTENERS_AVAILABLE, matchedListenerId);

      const listenerUser = await User.findById(matchedListenerId).select('name username avatarIndex gender');

      await ActivityLog.create({
        user: user.name,
        action: `Started ${callType} call`,
        type: 'call',
        icon: callType === 'video' ? 'videocam' : 'call',
        color: callType === 'video' ? '#3B82F6' : '#10B981',
      });

      const SystemSettings = require('../models/SystemSettings');
      const systemSettings = await SystemSettings.getSettings().catch(() => null);
      const customRingtoneUrl = systemSettings?.customRingtoneUrl || '';

      // Send push notification to listener
      try {
        console.log(`[CallService] Sending push notification to listener: ${matchedListenerId}`);
        PushService.sendPushNotification(matchedListenerId, {
          title: `Incoming ${callType === 'video' ? 'Video' : 'Audio'} Call`,
          body: `${user.name || 'Someone'} is calling you. Tap to answer.`,
          data: {
            type: 'incoming_call',
            callId: session._id.toString(),
            roomId: roomId,
            callerId: userId.toString(),
            callerName: user.name || 'User',
            avatarIndex: (user.avatarIndex || 0).toString(),
            gender: user.gender || 'Female',
            // Resolved avatar URL so the native incoming-call card can show the
            // caller's photo (the card can't run the frontend's getAvatarUrl).
            callerPhoto: getAvatarUrl(user.gender, user.avatarIndex),
            callType: callType,
            customRingtoneUrl: customRingtoneUrl,
            rejectUrl: `${(process.env.API_BASE_URL || process.env.PUBLIC_API_URL || BRAND.apiBaseFallback).replace(/\/$/, '')}/call/reject`,
            // TukTuk: rejectUrl: `${(process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'https://backend.tuktuk.app/api').replace(/\/$/, '')}/call/reject`,
            // Agora credentials for audio/video calls (accepting side / notification path)
            ...agoraPayload,
          }
        }).catch(err => {
          console.error('[CallService] Push notification promise failed:', err.message);
        });
      } catch (pushErr) {
        console.error('[CallService] Failed to queue push notification:', pushErr.message);
      }

      return {
        sessionId: session._id,
        roomId,
        callType,
        listenerId: matchedListenerId,
        listenerName: listenerUser?.name || 'Listener',
        listenerUsername: listenerUser?.username,
        listenerAvatarIndex: listenerUser?.avatarIndex || 0,
        listenerGender: listenerUser?.gender,
        listenerRating: listenerProfile?.rating || 0,
        customRingtoneUrl: customRingtoneUrl,
        ...agoraPayload,
        startTime: session.startTime,
      };
    } catch (error) {
      await redis.del(REDIS_KEYS.LOCK(listenerIdStr)).catch(() => {});
      throw error;
    }
  }

  static async rejectCall(sessionId, userId, reason = 'rejected') {
    if (sessionId && String(sessionId).startsWith('sample_')) {
      return {
        sessionId: String(sessionId),
        status: 'cancelled',
        reason,
        isSample: true,
      };
    }

    let session = null;
    if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
      session = await Session.findById(sessionId);
    }
    if (!session && sessionId) {
      session = await Session.findOne({ roomId: sessionId });
    }

    const userIdStr = userId ? userId.toString() : null;

    if (!session && userIdStr) {
      session = await Session.findOne({
        $or: [{ userId: userIdStr }, { listenerId: userIdStr }],
        isAccepted: { $ne: true },
        status: { $in: ['active', 'created', 'pending'] }
      }).sort({ createdAt: -1 });
    }

    if (!session) {
      if (userIdStr) {
        await Listener.findOneAndUpdate({ userId: userIdStr }, { isBusy: false, busySince: null }).catch(() => {});
        await MatchingService.releaseLock(userIdStr).catch(() => {});
        await redis.sadd(REDIS_KEYS.LISTENERS_AVAILABLE, userIdStr).catch(() => {});
      }
      return { success: true, message: 'No active session to reject' };
    }

    const sessIdStr = session._id.toString();
    const callerIdStr = session.userId.toString();
    const listenerIdStr = session.listenerId.toString();

    session.status = 'cancelled';
    session.endTime = new Date();
    await session.save();

    await Listener.findOneAndUpdate({ userId: listenerIdStr }, { isBusy: false, busySince: null }).catch(() => {});
    await MatchingService.releaseLock(listenerIdStr).catch(() => {});
    await redis.sadd(REDIS_KEYS.LISTENERS_AVAILABLE, listenerIdStr).catch(() => {});
    await redis.set(REDIS_KEYS.ONLINE(listenerIdStr), '1', 'EX', 30).catch(() => {});
    await PresenceService._updateScore(session.listenerId).catch(() => {});

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      const rejectPayload = { sessionId: sessIdStr, roomId: session.roomId, reason };

      io.to(`user_${callerIdStr}`).emit('call_rejected', rejectPayload);
      io.to(`user_${callerIdStr}`).emit('call_ended', { sessionId: sessIdStr, roomId: session.roomId });

      io.to(`user_${listenerIdStr}`).emit('call_rejected', rejectPayload);
      io.to(`user_${listenerIdStr}`).emit('call_ended', { sessionId: sessIdStr, roomId: session.roomId });

      if (session.roomId) {
        io.to(session.roomId).emit('call_rejected', rejectPayload);
        io.to(session.roomId).emit('call_ended', { sessionId: sessIdStr, roomId: session.roomId });
      }

      io.emit('listener_status_changed', { userId: listenerIdStr, isOnline: true, isBusy: false });
      const sseService = require('./sseService');
      sseService.broadcastListenerStatus(listenerIdStr, true, false, null);
    } catch (e) {
      console.error('[CallService.rejectCall] Socket emit error:', e.message);
    }

    try {
      PushService.sendPushNotification(callerIdStr, {
        title: 'Call Declined',
        body: 'The call was declined',
        data: {
          type: 'call_rejected',
          callId: sessIdStr,
          reason,
        },
      }).catch(() => {});
    } catch (e) {}

    return {
      sessionId: sessIdStr,
      status: 'cancelled',
      reason,
    };
  }

  static async endCall(sessionId, userId) {
    if (sessionId && String(sessionId).startsWith('sample_')) {
      return {
        sessionId: String(sessionId),
        status: 'cancelled',
        duration: 0,
        coinsDeducted: 0,
        isSample: true,
      };
    }

    let session = null;
    if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
      session = await Session.findById(sessionId);
    }
    if (!session && sessionId) {
      session = await Session.findOne({ roomId: sessionId });
    }

    const userIdStr = userId ? userId.toString() : null;
    let sessionUserIdStr = session?.userId?.toString();
    let sessionListenerIdStr = session?.listenerId?.toString();
    const searchUserId = userIdStr || sessionUserIdStr || sessionListenerIdStr;

    // Fallback: If session was not found or is already non-active, look up any active session for the user/listener
    if ((!session || session.status !== 'active') && searchUserId) {
      const activeSession = await Session.findOne({
        $or: [{ userId: searchUserId }, { listenerId: searchUserId }],
        status: 'active',
      }).sort({ createdAt: -1 });

      if (activeSession) {
        console.log(`[CallService.endCall] Switching target from inactive session ${session?._id} to active session ${activeSession._id}`);
        session = activeSession;
      }
    }

    if (!session) {
      throw new AppError('Session not found', 404);
    }

    sessionUserIdStr = session.userId.toString();
    sessionListenerIdStr = session.listenerId.toString();

    if (userIdStr && sessionUserIdStr !== userIdStr && sessionListenerIdStr !== userIdStr) {
      throw new AppError('You are not part of this session', 403);
    }

    if (session.status !== 'active') {
      // Already ended — ensure listener is marked free and locks/events are cleaned up idempotently
      await Listener.findOneAndUpdate({ userId: sessionListenerIdStr }, { isBusy: false, busySince: null }).catch(() => {});
      await MatchingService.releaseLock(sessionListenerIdStr).catch(() => {});
      await redis.sadd(REDIS_KEYS.LISTENERS_AVAILABLE, sessionListenerIdStr).catch(() => {});
      try {
        const { getIo } = require('../socket');
        getIo().to(`user_${sessionUserIdStr}`).emit('call_ended', { sessionId: session._id.toString(), roomId: session.roomId });
        getIo().to(`user_${sessionListenerIdStr}`).emit('call_ended', { sessionId: session._id.toString(), roomId: session.roomId });
        getIo().emit('listener_status_changed', { userId: sessionListenerIdStr, isOnline: true, isBusy: false });
      } catch (e) {}
      return {
        sessionId: session._id,
        roomId: session.roomId,
        callType: session.callType,
        startTime: session.startTime,
        endTime: session.endTime,
        duration: session.duration,
        coinsDeducted: session.coinsDeducted,
        status: session.status,
      };
    }

    const hasStarted = session.connectedAt != null || session.lastDeductionTime != null || session.isAccepted === true;

    if (!hasStarted) {
      // Call never connected or billing never started! Mark as cancelled.
      session.status = 'cancelled';
      session.endTime = new Date();
      session.duration = 0;
      session.coinsDeducted = 0;
      session.listenerEarnings = 0;
      session.zegoCost = 0;
      session.infraCost = 0;
      session.platformProfit = 0;
      await session.save();

      // Mark listener as not busy in DB
      await Listener.findOneAndUpdate({ userId: sessionListenerIdStr }, { isBusy: false, busySince: null });

      // The call never connected — tell the listener's device to stop ringing
      // (dismisses the native incoming-call card when the app is backgrounded/killed).
      const isMissed = false;
      const callerUser = await User.findById(sessionUserIdStr).select('name').catch(() => null);
      const callerName = callerUser?.name || 'Someone';

      try {
        PushService.sendPushNotification(sessionListenerIdStr, {
          title: '',
          body: '',
          data: {
            type: 'call_cancelled',
            callId: session._id.toString(),
            isMissed: 'false',
          },
        });
      } catch (pushErr) {
        console.error('[CallService] call_cancelled push failed:', pushErr.message);
      }

      try {
        const { getIo } = require('../socket');
        getIo().to(`user_${sessionUserIdStr}`).emit('call_ended', { sessionId: session._id.toString() });
        getIo().to(`user_${sessionListenerIdStr}`).emit('call_ended', { sessionId: session._id.toString() });
        getIo().emit('listener_status_changed', { userId: sessionListenerIdStr, isOnline: true, isBusy: false });
        const sseService = require('./sseService');
        sseService.broadcastListenerStatus(sessionListenerIdStr, true, false, null);
      } catch (e) {
        console.log('Socket or SSE error emitting call_ended/status changed', e.message);
      }

      await MatchingService.releaseLock(sessionListenerIdStr);
      await redis.sadd(REDIS_KEYS.LISTENERS_AVAILABLE, sessionListenerIdStr);
      await redis.set(REDIS_KEYS.ONLINE(sessionListenerIdStr), '1', 'EX', 30);
      await PresenceService._updateScore(session.listenerId);

      return {
        sessionId: session._id,
        roomId: session.roomId,
        callType: session.callType,
        startTime: session.startTime,
        endTime: session.endTime,
        duration: 0,
        coinsDeducted: 0,
        status: 'cancelled',
      };
    }

    // Stop the real-time billing timer
    try {
      const { stopCallBillingTimer } = require('../socket');
      stopCallBillingTimer(sessionId);
    } catch (e) {
      // Socket module may not be loaded in tests
    }

    // Finalize session status
    const endTime = new Date();
    session.endTime = endTime;
    session.status = 'completed';

    // Calculate duration strictly in minutes from when call was CONNECTED (connectedAt / lastDeductionTime)
    const connectRef = session.connectedAt || session.lastDeductionTime || session.startTime;
    const connectedMs = connectRef ? Math.max(0, endTime.getTime() - new Date(connectRef).getTime()) : 0;
    const connectedMins = Math.max(1, Math.ceil(connectedMs / 60000));
    session.duration = connectedMins;

    // Ensure coinsDeducted and listenerEarnings are properly calculated if missing/zero on completed call
    const isVideo = session.callType === 'video';
    const coinsPerMin = isVideo ? 40 : 10;
    
    let payoutRate = isVideo ? 4.00 : 1.00;
    try {
      const SystemSettings = require('../models/SystemSettings');
      const settings = await SystemSettings.getSettings().catch(() => null);
      if (settings) {
        payoutRate = isVideo ? (settings.videoPayoutRate ?? 4.00) : (settings.audioPayoutRate ?? 1.00);
      }
    } catch (e) {}

    if (!session.coinsDeducted || session.coinsDeducted === 0) {
      session.coinsDeducted = (session.duration || 1) * coinsPerMin;
    }
    if (!session.listenerEarnings || session.listenerEarnings === 0) {
      session.listenerEarnings = (session.duration || 1) * payoutRate;
    }

    await session.save();

    const sessIdStr = session._id.toString();

    // Ensure transaction records exist and listener earnings are credited upon call completion
    try {
      // 1. Ensure user call_debit transaction is recorded for this session
      if (session.coinsDeducted && session.coinsDeducted > 0) {
        const existingDebitTxs = await Transaction.find({
          type: 'call_debit',
          $or: [
            { 'metadata.sessionId': sessIdStr },
            { 'metadata.sessionId': session._id }
          ]
        });
        const totalDebitedCoins = existingDebitTxs.reduce((sum, tx) => sum + Math.abs(tx.coins || 0), 0);
        const undebitedCoins = session.coinsDeducted - totalDebitedCoins;

        if (undebitedCoins > 0) {
          const caller = await User.findById(session.userId);
          if (caller) {
            caller.coins = Math.max(0, caller.coins - undebitedCoins);
            await caller.save();
          }
        }

        await Transaction.findOneAndUpdate(
          {
            userId: session.userId,
            type: 'call_debit',
            $or: [
              { 'metadata.sessionId': sessIdStr },
              { 'metadata.sessionId': session._id }
            ]
          },
          {
            $set: {
              userId: session.userId,
              type: 'call_debit',
              amount: 0,
              coins: -session.coinsDeducted,
              description: `${session.callType || 'audio'} call session (${session.duration || 1} min)`,
              status: 'completed',
              'metadata.sessionId': sessIdStr,
            }
          },
          { upsert: true, new: true }
        );
      }

      // 2. Ensure listener call_credit transaction is recorded for this session
      if (session.listenerEarnings && session.listenerEarnings > 0 && session.listenerId) {
        const existingCreditTxs = await Transaction.find({
          type: 'call_credit',
          $or: [
            { 'metadata.sessionId': sessIdStr },
            { 'metadata.sessionId': session._id }
          ]
        });
        const totalCreditedAmount = existingCreditTxs.reduce((sum, tx) => sum + (tx.amount || 0), 0);
        const uncreditedEarnings = Math.round((session.listenerEarnings - totalCreditedAmount) * 100) / 100;

        if (uncreditedEarnings > 0) {
          const listenerProfile = await Listener.findOne({ userId: session.listenerId });
          if (listenerProfile) {
            listenerProfile.earnings = (listenerProfile.earnings || 0) + uncreditedEarnings;
            listenerProfile.todayEarnings = (listenerProfile.todayEarnings || 0) + uncreditedEarnings;
            await listenerProfile.save();
          }
        }

        await Transaction.findOneAndUpdate(
          {
            userId: session.listenerId,
            type: 'call_credit',
            $or: [
              { 'metadata.sessionId': sessIdStr },
              { 'metadata.sessionId': session._id }
            ]
          },
          {
            $set: {
              userId: session.listenerId,
              type: 'call_credit',
              amount: session.listenerEarnings,
              coins: 0,
              description: `${session.callType || 'audio'} call earnings (${session.duration || 1} min)`,
              status: 'completed',
              'metadata.sessionId': sessIdStr,
            }
          },
          { upsert: true, new: true }
        );
      }
    } catch (txErr) {
      console.error('[CallService] Error processing end-call transaction and listener credit:', txErr.message);
    }

    // Update listener call counters (earnings already credited per-minute by billing timer)
    await CallService.incrementListenerCounters(session.listenerId, session.callType);

    
    // Mark listener as not busy in DB
    await Listener.findOneAndUpdate({ userId: sessionListenerIdStr }, { isBusy: false, busySince: null });

    try {
      const { getIo } = require('../socket');
      getIo().to(`user_${sessionUserIdStr}`).emit('call_ended', { sessionId });
      getIo().to(`user_${sessionListenerIdStr}`).emit('call_ended', { sessionId });
      getIo().emit('listener_status_changed', { userId: sessionListenerIdStr, isOnline: true, isBusy: false });
      const sseService = require('./sseService');
      sseService.broadcastListenerStatus(sessionListenerIdStr, true, false, null);
    } catch (e) {
      console.log('Socket or SSE error emitting call_ended/status changed', e.message);
    }

    await MatchingService.releaseLock(sessionListenerIdStr);
    await redis.sadd(REDIS_KEYS.LISTENERS_AVAILABLE, sessionListenerIdStr);

    
    await redis.set(REDIS_KEYS.ONLINE(sessionListenerIdStr), '1', 'EX', 30);

    
    await PresenceService._updateScore(session.listenerId);

    return {
      sessionId: session._id,
      roomId: session.roomId,
      callType: session.callType,
      startTime: session.startTime,
      endTime: session.endTime,
      duration: session.duration,
      coinsDeducted: session.coinsDeducted,
      status: session.status,
    };
  }

    static async getSession(sessionId) {
    const session = await Session.findById(sessionId)
      .populate('userId', 'name username avatarIndex gender')
      .populate('listenerId', 'name username avatarIndex gender');
    if (!session) {
      throw new AppError('Session not found', 404);
    }

    // Attach fresh Agora credentials so both participants always join the
    // same channel — the client must never rely on stale hardcoded values.
    const agoraPayload = getAgoraCallPayload(session.roomId, session.callType);

    return {
      ...session.toObject(),
      ...agoraPayload,
    };
  }

    static async getUserHistory(userId, limit, offset) {
    return Session.findByUserId(userId, limit, offset);
  }

    static async getListenerHistory(listenerId, limit, offset) {
    return Session.findByListenerId(listenerId, limit, offset);
  }

  static async getActiveSession(userId) {
    const userIdStr = userId.toString();
    const session = await Session.findOne({
      status: 'active',
      isConverted: { $ne: true },
      callType: { $in: ['audio', 'video', 'chat'] },
      $or: [
        { userId: userIdStr },
        { listenerId: userIdStr }
      ]
    }).sort({ createdAt: -1 })
      .populate('userId', 'name username avatarIndex gender')
      .populate('listenerId', 'name username avatarIndex gender');
    if (!session) return null;

    // Attach fresh Agora credentials so a resumed call joins the same channel.
    const agoraPayload = getAgoraCallPayload(session.roomId, session.callType);

    return {
      ...session.toObject(),
      ...agoraPayload,
    };
  }

  static async getActiveIncomingCall(userId) {
    try {
      const userIdStr = userId.toString();
      const cutoff = new Date(Date.now() - 45 * 1000);

      const session = await Session.findOne({
        status: 'active',
        isAccepted: { $ne: true },
        callType: { $in: ['audio', 'video'] },
        listenerId: userIdStr,
        lastDeductionTime: { $exists: false },
        createdAt: { $gte: cutoff }
      }).populate('userId', 'name username avatarIndex gender');

      if (!session || !session.userId) return { hasIncomingCall: false };

      const caller = session.userId;
      const SystemSettings = require('../models/SystemSettings');
      const systemSettings = await SystemSettings.getSettings().catch(() => null);
      const customRingtoneUrl = systemSettings?.customRingtoneUrl || '';

      const agoraPayload = getAgoraCallPayload(session.roomId, session.callType);

      const callData = {
        type: 'incoming_call',
        callId: session._id.toString(),
        roomId: session.roomId,
        callerId: caller._id.toString(),
        callerName: caller.name || 'User',
        avatarIndex: (caller.avatarIndex || 0).toString(),
        gender: caller.gender || 'Female',
        callerPhoto: getAvatarUrl(caller.gender, caller.avatarIndex),
        callType: session.callType,
        customRingtoneUrl: customRingtoneUrl,
        rejectUrl: `${(process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'https://backend.tuktuk.app/api').replace(/\/$/, '')}/call/reject`,
        ...agoraPayload,
      };

      return {
        hasIncomingCall: true,
        callData,
      };
    } catch (err) {
      console.error('[CallService] getActiveIncomingCall error:', err.message);
      return { hasIncomingCall: false };
    }
  }
}

module.exports = CallService;
