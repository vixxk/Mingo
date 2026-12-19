const { redis, REDIS_KEYS } = require('../config/redis');
const Listener = require('../models/listenerModel');
const SampleListener = require('../models/SampleListener');
const SampleBusyService = require('./sampleBusyService');
const SystemSettings = require('../models/SystemSettings');
const AppError = require('../utils/appError');

class ListenerService {
    static async getRecommended(limit = 20, userLanguage = 'English', blockedUserIds = []) {
    // Query MongoDB directly for all approved listeners (online and offline)
    const listeners = await Listener.find({ status: 'approved' })
      .populate('userId', 'name username phone role gender avatarIndex isBanned isDeleted');

    const results = [];

    for (const listener of listeners) {
      if (!listener.userId || listener.userId.isBanned || listener.userId.isDeleted) continue;

      // Skip blocked listeners
      const listenerUserId = (listener.userId._id || listener.userId).toString();
      if (blockedUserIds.includes(listenerUserId)) continue;

      // Compute dynamic recommended score
      const stats = await Listener.getStats(listener.userId._id);
      let recentActivity = 0.1;
      if (stats) {
        const { secondsSinceLastSession } = stats;
        if (secondsSinceLastSession < 3600) {
          recentActivity = 1.0;
        } else if (secondsSinceLastSession < 86400) {
          recentActivity = 0.5;
        }
      }

      const rating = listener.rating || 0;
      const totalSessions = listener.totalSessions || 0;

      const score =
        rating * 0.6 +
        Math.log(totalSessions + 1) * 0.2 +
        recentActivity * 0.2;

      const listenerLanguages = listener.publicProfile?.languages || ['English'];
      const speaksUserLanguage = listenerLanguages.some(
        (lang) => lang && lang.toLowerCase() === userLanguage.toLowerCase()
      );

      const isUserListenerRole = listener.userId?.role === 'LISTENER';
      const actualIsOnline = isUserListenerRole && !!listener.isOnline;

      results.push({
        id: listener.userId._id || listener.userId,
        name: listener.displayName || listener.userId.name,
        username: listener.userId.username,
        gender: listener.userId.gender,
        avatarIndex: listener.userId.avatarIndex,
        rating: listener.rating,
        totalSessions: listener.totalSessions,
        isOnline: actualIsOnline,
        isBusy: isUserListenerRole ? listener.isBusy : false,
        busySince: isUserListenerRole ? listener.busySince : null,
        isVerified: listener.verified,
        bestChoice: listener.bestChoice,
        audioEnabled: listener.audioEnabled,
        videoEnabled: listener.videoEnabled,
        chatEnabled: listener.chatEnabled,
        gradientColors: listener.gradientColors,
        hookline: listener.publicProfile?.hookline || '',
        profileImage: listener.publicProfile?.profileImage || listener.profileImage,
        languages: listenerLanguages,
        speaksUserLanguage,
        score,
      });
    }

    // Append enabled sample/fake listener profiles (always shown online)
    try {
      const settings = await SystemSettings.getSettings();
      await SampleListener.ensureSeeded(settings);
      if (settings.sampleListenersEnabled !== false) {
        const samples = await SampleListener.find({ isEnabled: true }).lean();
        const busyMap = SampleBusyService.getBusyMap(samples);
        for (const s of samples) {
          const sampleIdStr = s._id.toString();
          if (blockedUserIds.includes(sampleIdStr)) continue;
          const busyState = busyMap.get(sampleIdStr);
          const sampleLanguages = Array.isArray(s.languages) && s.languages.length > 0 ? s.languages : ['Hindi'];
          const speaksUserLanguage = sampleLanguages.some(
            (lang) => lang && lang.toLowerCase() === userLanguage.toLowerCase()
          );
          const rating = s.rating || 4.8;
          const totalSessions = s.totalSessions || 45;
          const score = rating * 0.6 + Math.log(totalSessions + 1) * 0.2 + 0.2;

          results.push({
            id: s._id,
            name: s.name,
            username: s.name.toLowerCase().replace(/[^a-z0-9]+/g, ''),
            gender: s.gender || 'Female',
            avatarIndex: s.avatarIndex || 0,
            rating,
            totalSessions,
            isOnline: true,
            isBusy: Boolean(busyState?.isBusy),
            busySince: busyState?.busySince || null,
            isVerified: s.isVerified !== false,
            bestChoice: !!s.bestChoice,
            audioEnabled: s.audioEnabled !== false,
            videoEnabled: s.videoEnabled !== false,
            chatEnabled: s.chatEnabled !== false,
            gradientColors: s.gradientColors || ['#3B82F6', '#8B5CF6'],
            hookline: s.hookline || '',
            profileImage: null,
            languages: sampleLanguages,
            category: s.category || 'Hindi',
            isSample: true,
            ringDurationSeconds: s.ringDurationSeconds || 20,
            speaksUserLanguage,
            score,
          });
        }
      }
    } catch (sampleErr) {
      console.warn('[ListenerService] Sample listeners load warning:', sampleErr.message);
    }

    // Sort by online first, then language match, then recommended score descending
    results.sort((a, b) => {
      if (a.isOnline && !b.isOnline) return -1;
      if (!a.isOnline && b.isOnline) return 1;
      if (a.speaksUserLanguage && !b.speaksUserLanguage) return -1;
      if (!a.speaksUserLanguage && b.speaksUserLanguage) return 1;
      return b.score - a.score;
    });

    // Position the busy fake/sample profiles among online profiles:
    // Keep 1 busy sample profile pinned at the very top (index 0), and mix any
    // other busy sample profile(s) at a random position among the rest of the online profiles.
    const onlineResults = results.filter((r) => r.isOnline);
    const offlineResults = results.filter((r) => !r.isOnline);
    const busySamples = onlineResults.filter((r) => r.isSample && r.isBusy);

    if (busySamples.length > 0) {
      const topBusySample = busySamples[0];
      const otherBusySamples = busySamples.slice(1);
      const otherBusyIds = new Set(busySamples.map((r) => String(r.id)));
      const nonBusyOnline = onlineResults.filter((r) => !otherBusyIds.has(String(r.id)));

      // Insert remaining busy sample profile(s) at a pseudo-random position within nonBusyOnline
      // (keyed to id + busySince so it stays stable during the same busy stint and moves when rotated).
      for (const sample of otherBusySamples) {
        const seedStr = `${sample.id}:${sample.busySince ? new Date(sample.busySince).getTime() : 0}`;
        let hash = 0;
        for (let i = 0; i < seedStr.length; i += 1) {
          hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
        }
        // Choose an index >= 1 (when there are other online profiles) so it mixes in rather than sitting right under the top one
        const minIdx = nonBusyOnline.length > 0 ? 1 : 0;
        const maxIdx = nonBusyOnline.length;
        const insertIdx = minIdx + (hash % (maxIdx - minIdx + 1));
        nonBusyOnline.splice(insertIdx, 0, sample);
      }

      const arranged = [topBusySample, ...nonBusyOnline, ...offlineResults];
      return arranged.slice(0, limit);
    }

    return results.slice(0, limit);
  }

    static async getProfile(listenerId) {
    const listener = await Listener.findByUserId(listenerId);
    if (listener && (!listener.userId || listener.userId.isDeleted)) {
      throw new AppError('Listener not found', 404);
    }
    if (!listener) {
      const settings = await SystemSettings.getSettings().catch(() => null);
      if (settings && settings.sampleListenersEnabled !== false) {
        await SampleListener.ensureSeeded(settings).catch(() => {});
        const sample = await SampleListener.findOne({ _id: listenerId, isEnabled: true }).lean().catch(() => null);
        if (sample) {
          const enabledSamples = await SampleListener.find({ isEnabled: true }).select('_id').lean().catch(() => [sample]);
          const busyState = SampleBusyService.getBusyStatus(sample._id.toString(), enabledSamples);
          return {
            id: sample._id,
            name: sample.name,
            displayName: sample.name,
            username: sample.name.toLowerCase().replace(/[^a-z0-9]+/g, ''),
            gender: sample.gender || 'Female',
            avatarIndex: sample.avatarIndex || 0,
            rating: sample.rating || 4.8,
            totalSessions: sample.totalSessions || 45,
            isOnline: true,
            isBusy: busyState.isBusy,
            busySince: busyState.busySince,
            verified: sample.isVerified !== false,
            bestChoice: !!sample.bestChoice,
            introAudioUrl: null,
            gradientColors: sample.gradientColors || ['#3B82F6', '#8B5CF6'],
            earnings: 0,
            audioCalls: sample.totalSessions || 45,
            videoCalls: 0,
            audioEnabled: sample.audioEnabled !== false,
            videoEnabled: sample.videoEnabled !== false,
            chatEnabled: sample.chatEnabled !== false,
            isSample: true,
            ringDurationSeconds: sample.ringDurationSeconds || 20,
            publicProfile: {
              hookline: sample.hookline || '',
              aboutMe: sample.bio || '',
              expertiseTags: sample.expertiseTags || [],
              languages: sample.languages || ['Hindi'],
            },
            createdAt: sample.createdAt,
          };
        }
      }
      throw new AppError('Listener not found', 404);
    }

    const isUserListenerRole = listener.userId?.role === 'LISTENER';
    return {
      id: listener.userId?._id || listener.userId,
      name: listener.userId?.name,
      displayName: listener.displayName,
      username: listener.userId?.username,
      gender: listener.userId?.gender,
      avatarIndex: listener.userId?.avatarIndex,
      email: listener.userId?.email,
      rating: listener.rating,
      totalSessions: listener.totalSessions,
      isOnline: isUserListenerRole && !!listener.isOnline,
      verified: listener.verified,
      bestChoice: listener.bestChoice,
      introAudioUrl: listener.introAudioUrl,
      gradientColors: listener.gradientColors,
      earnings: listener.earnings,
      audioCalls: listener.audioCalls,
      videoCalls: listener.videoCalls,
      audioEnabled: listener.audioEnabled,
      videoEnabled: listener.videoEnabled,
      chatEnabled: listener.chatEnabled,
      profileImage: listener.publicProfile?.profileImage || listener.profileImage,
      publicProfile: listener.publicProfile || {},
      createdAt: listener.createdAt,
    };
  }
}

module.exports = ListenerService;
