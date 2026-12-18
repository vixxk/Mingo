const Conversation = require('../models/conversationModel');
const Message = require('../models/messageModel');
const User = require('../models/userModel');
const SampleListener = require('../models/SampleListener');
const SystemSettings = require('../models/SystemSettings');
const ApiResponse = require('../utils/apiResponse');
const BRAND = require('../config/brand');

class ChatController {
  static async getConversations(req, res, next) {
    try {
      const userId = req.user.id;
      const Session = require('../models/sessionModel');
      const Listener = require('../models/listenerModel');

      // Get all chat sessions involving this user
      const chatSessions = await Session.find({
        $or: [{ userId }, { listenerId: userId }],
        callType: 'chat'
      })
      .populate('userId', 'name username avatarIndex gender profileImage')
      .populate('listenerId', 'name username avatarIndex gender profileImage')
      .sort({ startTime: -1 });

      // Get all conversations involving this user
      const conversations = await Conversation.find({
        participants: userId
      })
      .populate('participants', 'name username avatarIndex gender profileImage role')
      .populate('sampleListenerId', 'name gender avatarIndex isEnabled audioEnabled videoEnabled chatEnabled')
      .populate('lastMessage')
      .sort({ updatedAt: -1 });

      let sampleGlobalEnabled = true;
      if (conversations.some(c => !!c.sampleListenerId)) {
        const settings = await SystemSettings.getSettings().catch(() => null);
        if (settings && settings.sampleListenersEnabled === false) {
          sampleGlobalEnabled = false;
        }
      }

      const cards = [];

      // Build a map of listener online state for the conversation partners so
      // the messages list can show a real online dot (regular users are not
      // presence-tracked). Uses the same persisted flag as the profile/chat.
      const listenerOnlineMap = {};
      try {
        const otherUserIds = [];
        for (const conv of conversations) {
          const otherUser = conv.participants.find(p => p._id.toString() !== userId);
          if (otherUser && (otherUser.role === 'LISTENER' || (otherUser.role || '').endsWith('_LISTENER'))) {
            otherUserIds.push(otherUser._id);
          }
        }
        if (otherUserIds.length) {
          const listenerDocs = await Listener.find({ userId: { $in: otherUserIds } }).select('userId isOnline');
          listenerDocs.forEach(l => { listenerOnlineMap[l.userId.toString()] = !!l.isOnline; });
        }
      } catch (mapErr) {
        console.error('Error building listener online map:', mapErr.message);
      }

      for (const conv of conversations) {
        // Find all sessions for this conversation
        const convSessions = chatSessions.filter(s => {
          const sUserId = s.userId?._id ? s.userId._id.toString() : s.userId?.toString();
          const sListenerId = s.listenerId?._id ? s.listenerId._id.toString() : s.listenerId?.toString();
          const p0Id = conv.participants[0]?._id ? conv.participants[0]._id.toString() : conv.participants[0]?.toString();
          const p1Id = conv.participants[1]?._id ? conv.participants[1]._id.toString() : conv.participants[1]?.toString();
          
          return (sUserId === p0Id && sListenerId === p1Id) || (sUserId === p1Id && sListenerId === p0Id);
        });

        const otherUser = conv.participants.find(p => p && p._id.toString() !== userId);
        const sample = conv.sampleListenerId || null;
        const isSampleConv = !!sample;
        const unreadCount = conv.unreadCount ? (conv.unreadCount.get(userId) || 0) : 0;
        const isSupport = !isSampleConv && otherUser && (otherUser.role === 'ADMIN' || otherUser.role.endsWith('_ADMIN'));

        if (convSessions.length === 0) {
          // No sessions at all: push a default card
          cards.push({
            id: conv._id,
            otherUserId: isSampleConv ? sample._id.toString() : otherUser?._id?.toString(),
            sessionId: null,
            name: isSampleConv
              ? (sample.name || 'Listener')
              : (isSupport ? BRAND.supportName : (otherUser?.name || otherUser?.username || 'Unknown')),
            // TukTuk: name: isSupport ? 'TukTuk Support' : ...
            gender: isSampleConv ? (sample.gender || 'Female') : otherUser?.gender,
            avatarIndex: isSampleConv ? (sample.avatarIndex || 0) : otherUser?.avatarIndex,
            image: isSampleConv ? null : otherUser?.profileImage,
            // Only real messages belong on the card — a system prompt (e.g.
            // "Please recharge") would preview a page that can't render it.
            lastMessage: (conv.lastMessage && conv.lastMessage.senderModel !== 'System' ? conv.lastMessage.content : null) || 'Say hello!',
            time: conv.lastMessage?.createdAt || conv.updatedAt,
            unread: unreadCount,
            isOnline: isSampleConv
              ? (sampleGlobalEnabled && sample.isEnabled !== false)
              : !!listenerOnlineMap[otherUser?._id?.toString()],
            sessionStatus: 'none',
            isAdmin: isSupport,
            isSample: isSampleConv,
          });
          continue;
        }

        // ── One card PER chat session (each session is its own page) ──
        const sortedSessions = [...convSessions].sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
        const latestSession = sortedSessions[0];

        // A session page shows the WHOLE phase the session belongs to: from
        // where the previous session left off (or the conversation start) up
        // to this session's end. The message that STARTED the session is saved
        // a moment BEFORE session.startTime is recorded, so a window bounded
        // by startTime silently drops it — sessions looked empty even when
        // the user had sent a message (and the card previewed one).
        const ascSessions = [...sortedSessions].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        const phaseStartBySession = new Map();
        let runningPhaseStart = conv.createdAt;
        for (const s of ascSessions) {
          phaseStartBySession.set(s._id.toString(), runningPhaseStart);
          // Only actually-ended sessions advance the boundary — mirrors the
          // _lastEndedChatSession query used by the session page exactly.
          if (s.endTime && (s.status === 'completed' || s.status === 'cancelled')) {
            runningPhaseStart = s.endTime;
          }
        }

        // A "current phase" card (sessionId: null) is added when a REAL
        // message was sent after the last session ended — i.e. the user's
        // free-message phase of a brand-new session that hasn't been paid for
        // yet. System prompts are ephemeral and never count (they would show
        // a preview the page can't render).
        const conversationLastMessage = conv.lastMessage;
        const lastRealMessage =
          conversationLastMessage && conversationLastMessage.senderModel !== 'System'
            ? conversationLastMessage
            : null;
        const hasNewerPhaseMessages =
          latestSession &&
          latestSession.status !== 'active' &&
          latestSession.endTime &&
          lastRealMessage &&
          new Date(lastRealMessage.createdAt) > new Date(latestSession.endTime);

        for (const session of sortedSessions) {
          const isLatest = session._id.toString() === latestSession._id.toString();

          // Auto-complete an expired active session (paid blocks used up)
          if (session.status === 'active') {
            const startTime = session.startTime;
            const coinsDeducted = session.coinsDeducted || 10;
            const CHAT_SESSION_DURATION = 5 * 60 * 1000;
            const paidBlocks = Math.ceil(coinsDeducted / 10);
            const paidDuration = paidBlocks * CHAT_SESSION_DURATION;
            const expirationTime = new Date(startTime).getTime() + paidDuration;

            if (Date.now() >= expirationTime) {
              session.status = 'completed';
              session.endTime = new Date(expirationTime);
              await session.save();

              if (isLatest) {
                conv.chatSession = {
                  active: false,
                  startedBy: null,
                  startTime: null,
                  lastDeductionTime: null,
                  sessionId: null,
                  status: 'none'
                };
                await conv.save();
              }
            }
          }

          // Find the last real message inside this session's phase window.
          // This MUST mirror the session page (initiateConversation) exactly:
          // same lower bound, same upper bound, same System exclusion — so a
          // card preview is always something the page will actually show.
          const query = {
            conversationId: conv._id,
            createdAt: { $gt: phaseStartBySession.get(session._id.toString()) || conv.createdAt },
            senderModel: { $ne: 'System' }
          };
          if (session.endTime) {
            query.createdAt.$lte = session.endTime;
          }

          const lastMsg = await Message.findOne(query).sort({ createdAt: -1 });

          cards.push({
            id: conv._id,
            otherUserId: otherUser?._id?.toString(),
            sessionId: session._id,
            name: isSupport ? BRAND.supportName : (otherUser?.name || otherUser?.username || 'Unknown'),
            // TukTuk: name: isSupport ? 'TukTuk Support' : ...
            gender: otherUser?.gender,
            avatarIndex: otherUser?.avatarIndex,
            image: otherUser?.profileImage,
            lastMessage: lastMsg?.content || 'Session started',
            time: lastMsg?.createdAt || session.startTime,
            unread: (isLatest && !hasNewerPhaseMessages) ? unreadCount : 0,
            isOnline: !!listenerOnlineMap[otherUser?._id?.toString()],
            sessionStatus: session.status, // 'active' | 'completed' | 'cancelled'
            duration: session.duration,
            startTime: session.startTime,
            endTime: session.endTime,
            listenerEarnings: session.listenerEarnings || 0,
            coinsDeducted: session.coinsDeducted || 0,
            isAdmin: isSupport
          });
        }

        // Current-phase card on top (the fresh, unpaid session window)
        if (hasNewerPhaseMessages) {
          cards.push({
            id: conv._id,
            otherUserId: otherUser?._id?.toString(),
            sessionId: null,
            name: isSupport ? BRAND.supportName : (otherUser?.name || otherUser?.username || 'Unknown'),
            // TukTuk: name: isSupport ? 'TukTuk Support' : ...
            gender: otherUser?.gender,
            avatarIndex: otherUser?.avatarIndex,
            image: otherUser?.profileImage,
            lastMessage: lastRealMessage.content || 'Say hello!',
            time: lastRealMessage.createdAt,
            unread: unreadCount,
            isOnline: !!listenerOnlineMap[otherUser?._id?.toString()],
            sessionStatus: 'none',
            duration: 0,
            startTime: null,
            endTime: null,
            listenerEarnings: 0,
            coinsDeducted: 0,
            isAdmin: isSupport
          });
        }
      }

      // Sort cards by time (newest first)
      cards.sort((a, b) => new Date(b.time) - new Date(a.time));

      return ApiResponse.success(res, cards, 'Conversations retrieved successfully');
    } catch (err) {
      next(err);
    }
  }

  /**
   * Load the real (non-system) messages that belong to a session's PHASE
   * window: from where the previous session left off (or the conversation
   * start) up to the session's end. The lower bound is deliberately NOT the
   * session's startTime — the message that starts a session is saved a moment
   * BEFORE startTime is recorded, so a startTime-bound window silently drops
   * it and the page renders empty.
   * @param {String} conversationId - the conversation the session belongs to
   * @param {Date} startTime - phase start (previous session end / conversation created)
   * @param {Date|null} endTime - session end (null = still running)
   */
  static async _sessionMessages(conversationId, startTime, endTime) {
    const query = {
      conversationId,
      createdAt: { $gt: startTime },
      senderModel: { $ne: 'System' },
    };
    if (endTime) {
      query.createdAt.$lte = endTime;
    }
    return Message.find(query).sort({ createdAt: 1 }).populate('sender', '_id name username');
  }

  /**
   * Find the most recent chat session between the two participants that has
   * ended (completed / cancelled). Used to scope the "current phase" — the
   * period after the last session, during which the user gets one free message.
   * Pass `before` (a Date) to only consider sessions that ended before that
   * time — used to find the phase boundary for an earlier session.
   */
  static async _lastEndedChatSession(participantIds, before) {
    const Session = require('../models/sessionModel');
    const query = {
      userId: { $in: participantIds },
      listenerId: { $in: participantIds },
      callType: 'chat',
      status: { $in: ['completed', 'cancelled'] },
      endTime: { $ne: null }, // only sessions that actually ended
    };
    if (before) {
      query.endTime.$lt = before;
    }
    return Session.findOne(query).sort({ endTime: -1 });
  }

  static async getMessages(req, res, next) {
    try {
      const messages = await Message.find({
        conversationId: req.params.id
      })
      .sort({ createdAt: 1 });

      
      await Conversation.findByIdAndUpdate(req.params.id, {
        [`unreadCount.${req.user.id}`]: 0
      });

      try {
        const sseService = require('../services/sseService');
        sseService.notifyUser(req.user.id);
      } catch (sseErr) {
        console.error('SSE notification error in getMessages:', sseErr);
      }

      return ApiResponse.success(res, messages, 'Messages retrieved successfully');
    } catch (err) {
      next(err);
    }
  }

  static async initiateConversation(req, res, next) {
    try {
      const { targetId, sessionId } = req.body;
      if (!targetId) {
        return ApiResponse.validationError(res, 'targetId is required');
      }

      let conversation = null;
      const mongoose = require('mongoose');

      if (mongoose.Types.ObjectId.isValid(targetId)) {
        conversation = await Conversation.findById(targetId);
      }

      if (!conversation && mongoose.Types.ObjectId.isValid(targetId)) {
        const userExists = await User.findById(targetId);
        if (userExists) {
          conversation = await Conversation.findOne({
            participants: { $all: [req.user.id, targetId] }
          });

          if (!conversation) {
            conversation = await Conversation.create({
              participants: [req.user.id, targetId],
              unreadCount: {},
              freeMessageUsed: {}
            });
          }
        } else {
          // Check if targetId belongs to an enabled SampleListener profile
          conversation = await Conversation.findOne({
            participants: req.user.id,
            sampleListenerId: targetId,
          }) || await Conversation.findOne({
            participants: { $all: [req.user.id, targetId] }
          });

          if (!conversation) {
            const settings = await SystemSettings.getSettings().catch(() => null);
            if (!settings || settings.sampleListenersEnabled !== false) {
              const sample = await SampleListener.findOne({ _id: targetId, isEnabled: true });
              if (sample) {
                const SampleBusyService = require('../services/sampleBusyService');
                const enabledSamples = await SampleListener.find({ isEnabled: true }).select('_id').lean().catch(() => [sample]);
                const busyState = SampleBusyService.getBusyStatus(sample._id.toString(), enabledSamples);
                if (busyState.isBusy) {
                  return ApiResponse.badRequest(res, 'Listener is currently busy');
                }
                if (sample.chatEnabled === false) {
                  return ApiResponse.badRequest(res, 'Chat is disabled for this listener');
                }
                conversation = await Conversation.create({
                  participants: [req.user.id, sample._id],
                  sampleListenerId: sample._id,
                  unreadCount: {},
                  freeMessageUsed: {}
                });
              }
            }
          }
        }
      }

      if (!conversation) {
        return ApiResponse.notFound(res, 'Conversation or participant not found');
      }

      let messages = [];
      let returnedChatSession = conversation.chatSession;

      // ── Opened a SPECIFIC session page → that session's phase window ──
      // Validate the session actually belongs to this conversation (both
      // participants match) so a foreign/stale id can never scope the view.
      let scopedSession = null;
      if (sessionId) {
        const Session = require('../models/sessionModel');
        const session = await Session.findById(sessionId);
        const belongsToConversation = session &&
          conversation.participants.some(p => p.toString() === String(session.userId?._id || session.userId)) &&
          conversation.participants.some(p => p.toString() === String(session.listenerId?._id || session.listenerId));
        if (session && belongsToConversation) {
          scopedSession = session;
        }
      }

      if (scopedSession) {
        const prevEnded = await ChatController._lastEndedChatSession(conversation.participants, scopedSession.startTime);
        const phaseStart = (prevEnded && prevEnded.endTime) || conversation.createdAt;
        messages = await ChatController._sessionMessages(
          conversation._id,
          phaseStart,
          scopedSession.endTime || new Date()
        );

        returnedChatSession = {
          active: scopedSession.status === 'active',
          startedBy: scopedSession.userId,
          startTime: scopedSession.startTime,
          lastDeductionTime: scopedSession.lastDeductionTime,
          sessionId: scopedSession._id,
          status: scopedSession.status
        };
      } else {
        // ── Fresh page (no sessionId) → resume an active session if one is
        // running, otherwise scope to the current unpaid phase window. ──
        const Session = require('../models/sessionModel');
        const activeSession = await Session.findOne({
          userId: { $in: conversation.participants },
          listenerId: { $in: conversation.participants },
          callType: 'chat',
          status: 'active'
        });

        if (activeSession) {
          const startTime = activeSession.startTime;
          const coinsDeducted = activeSession.coinsDeducted || 10;
          const CHAT_SESSION_DURATION = 5 * 60 * 1000;
          const paidBlocks = Math.ceil(coinsDeducted / 10);
          const paidDuration = paidBlocks * CHAT_SESSION_DURATION;
          const expirationTime = new Date(startTime).getTime() + paidDuration;

          if (Date.now() >= expirationTime) {
            activeSession.status = 'completed';
            activeSession.endTime = new Date(expirationTime);
            await activeSession.save();

            conversation.chatSession = {
              active: false,
              startedBy: null,
              startTime: null,
              lastDeductionTime: null,
              sessionId: null,
              status: 'none'
            };
            await conversation.save();

            returnedChatSession = conversation.chatSession;
          } else {
            const prevEnded = await ChatController._lastEndedChatSession(conversation.participants, activeSession.startTime);
            const phaseStart = (prevEnded && prevEnded.endTime) || conversation.createdAt;
            messages = await ChatController._sessionMessages(
              conversation._id,
              phaseStart,
              null
            );

            returnedChatSession = {
              active: true,
              startedBy: activeSession.userId,
              startTime: activeSession.startTime,
              lastDeductionTime: activeSession.lastDeductionTime,
              sessionId: activeSession._id,
              status: 'active'
            };
          }
        }

        // No active session → the current phase: everything sent after the
        // last ended session (the user's free-message window of a new session).
        // System messages are excluded so a fresh page never opens on top of a
        // stale "Session ended" / recharge banner from the previous session.
        if (!returnedChatSession || !returnedChatSession.active) {
          const lastEnded = await ChatController._lastEndedChatSession(conversation.participants);
          const phaseStart = (lastEnded && lastEnded.endTime) || conversation.createdAt;

          messages = await Message.find({
            conversationId: conversation._id,
            createdAt: { $gt: phaseStart },
            senderModel: { $ne: 'System' },
          })
            .sort({ createdAt: 1 })
            .populate('sender', '_id name username');

          returnedChatSession = {
            active: false,
            startedBy: lastEnded ? lastEnded.userId : null,
            startTime: null,
            lastDeductionTime: null,
            // Keep the last ended session's id so the client can tell that a
            // paid session already happened for this pair (listener gating).
            sessionId: lastEnded ? lastEnded._id : null,
            status: 'none'
          };
        }
      }

      await Conversation.findByIdAndUpdate(conversation._id, {
        [`unreadCount.${req.user.id}`]: 0
      });

      try {
        const sseService = require('../services/sseService');
        sseService.notifyUser(req.user.id);
      } catch (sseErr) {
        console.error('SSE notification error in initiateConversation:', sseErr);
      }

      let isSupport = false;
      let isSampleConv = Boolean(conversation.sampleListenerId);
      let otherUser = null;
      const otherParticipantId = conversation.participants.find(p => p.toString() !== req.user.id.toString());
      if (isSampleConv) {
        const sampleDoc = await SampleListener.findById(conversation.sampleListenerId).lean();
        if (sampleDoc) {
          const settings = await SystemSettings.getSettings().catch(() => null);
          const sampleOnline = (!settings || settings.sampleListenersEnabled !== false) && sampleDoc.isEnabled !== false;
          otherUser = {
            id: sampleDoc._id,
            name: sampleDoc.name,
            username: sampleDoc.name.toLowerCase().replace(/[^a-z0-9]+/g, ''),
            avatarIndex: sampleDoc.avatarIndex || 0,
            gender: sampleDoc.gender || 'Female',
            profileImage: null,
            role: 'LISTENER',
            isSample: true,
            isOnline: sampleOnline,
            audioEnabled: sampleDoc.audioEnabled !== false,
            videoEnabled: sampleDoc.videoEnabled !== false,
            chatEnabled: sampleDoc.chatEnabled !== false,
          };
        }
      } else if (otherParticipantId) {
        const otherUserObj = await User.findById(otherParticipantId).select('name username avatarIndex gender profileImage role');
        if (otherUserObj) {
          if (otherUserObj.role === 'ADMIN' || otherUserObj.role.endsWith('_ADMIN')) {
            isSupport = true;
          }
          otherUser = {
            id: otherUserObj._id,
            name: otherUserObj.name,
            username: otherUserObj.username,
            avatarIndex: otherUserObj.avatarIndex,
            gender: otherUserObj.gender,
            profileImage: otherUserObj.profileImage,
            role: otherUserObj.role,
          };
        } else {
          const fallbackSample = await SampleListener.findById(otherParticipantId).lean().catch(() => null);
          if (fallbackSample) {
            isSampleConv = true;
            const settings = await SystemSettings.getSettings().catch(() => null);
            const sampleOnline = (!settings || settings.sampleListenersEnabled !== false) && fallbackSample.isEnabled !== false;
            otherUser = {
              id: fallbackSample._id,
              name: fallbackSample.name,
              username: fallbackSample.name.toLowerCase().replace(/[^a-z0-9]+/g, ''),
              avatarIndex: fallbackSample.avatarIndex || 0,
              gender: fallbackSample.gender || 'Female',
              profileImage: null,
              role: 'LISTENER',
              isSample: true,
              isOnline: sampleOnline,
              audioEnabled: fallbackSample.audioEnabled !== false,
              videoEnabled: fallbackSample.videoEnabled !== false,
              chatEnabled: fallbackSample.chatEnabled !== false,
            };
          }
        }
      }

      return ApiResponse.success(res, {
        conversationId: conversation._id,
        participants: conversation.participants,
        chatSession: returnedChatSession,
        messages,
        otherUser,
        isAdmin: isSupport,
        isSample: isSampleConv,
      }, 'Conversation initiated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async sseUnreadCount(req, res, next) {
    try {
      const userId = req.user.id;
      
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();
      
      const sseService = require('../services/sseService');
      sseService.addClient(userId, res);
      
      await sseService.sendUnreadCount(userId, res);
      
      const keepAlive = setInterval(() => {
        res.write(': keep-alive\n\n');
      }, 30000);
      
      req.on('close', () => {
        clearInterval(keepAlive);
        sseService.removeClient(userId, res);
        res.end();
      });
    } catch (err) {
      console.error('SSE endpoint error:', err);
      if (!res.headersSent) {
        next(err);
      }
    }
  }
}

module.exports = ChatController;
