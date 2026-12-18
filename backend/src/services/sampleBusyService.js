/**
 * Manages a dynamic set of busy sample/fake listener profiles entirely on the backend.
 * Keeps 2 random enabled sample profiles marked as busy at any time, cycling each slot
 * to a different random profile on staggered realistic call durations so the app UI
 * reflects live activity without any frontend changes.
 */
const TARGET_BUSY_COUNT = 2;
const MIN_BUSY_DURATION_MS = 90 * 1000;  // 1.5 minutes
const MAX_BUSY_DURATION_MS = 240 * 1000; // 4 minutes
const INITIAL_OFFSET_MAX_MS = 150 * 1000;

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

class SampleBusyService {
  constructor() {
    this.slots = []; // [{ id: string, busySince: Date, expiresAt: number }]
    this.initialized = false;
  }

  /**
   * Synchronizes active busy slots against the enabled sample listeners and returns
   * a Map of sampleId -> { isBusy: true, busySince: Date }.
   */
  getBusyMap(enabledSamples = [], nowMs = Date.now()) {
    const validIds = [...new Set(
      (enabledSamples || [])
        .map((s) => (typeof s === 'string' ? s : s?._id || s?.id))
        .filter(Boolean)
        .map((id) => String(id))
    )];

    const result = new Map();
    if (validIds.length === 0) {
      this.slots = [];
      return result;
    }

    const validSet = new Set(validIds);
    const recentlyFreed = new Set();

    // Remove disabled/deleted profiles and expired busy stints
    const remainingSlots = [];
    for (const slot of this.slots) {
      if (!validSet.has(slot.id)) {
        continue;
      }
      if (slot.expiresAt <= nowMs) {
        recentlyFreed.add(slot.id);
        continue;
      }
      remainingSlots.push(slot);
    }
    this.slots = remainingSlots;

    const targetCount = Math.min(TARGET_BUSY_COUNT, validIds.length);
    const isInitialFill = !this.initialized;

    while (this.slots.length < targetCount) {
      const activeIds = new Set(this.slots.map((s) => s.id));
      let candidates = validIds.filter((id) => !activeIds.has(id) && !recentlyFreed.has(id));
      if (candidates.length === 0) {
        candidates = validIds.filter((id) => !activeIds.has(id));
      }
      if (candidates.length === 0) break;

      const chosenId = candidates[Math.floor(Math.random() * candidates.length)];

      let busySinceMs = nowMs;
      let expiresAt = nowMs + randomInt(MIN_BUSY_DURATION_MS, MAX_BUSY_DURATION_MS);

      if (isInitialFill) {
        // Stagger initial busy start and expiration so slots show varied elapsed times and rotate asynchronously
        const alreadyElapsed = randomInt(0, INITIAL_OFFSET_MAX_MS);
        const remaining = randomInt(45 * 1000, MAX_BUSY_DURATION_MS - 30 * 1000);
        busySinceMs = nowMs - alreadyElapsed;
        expiresAt = nowMs + remaining;
      }

      this.slots.push({
        id: chosenId,
        busySince: new Date(busySinceMs),
        expiresAt,
      });
    }

    this.initialized = true;

    for (const slot of this.slots) {
      result.set(slot.id, {
        isBusy: true,
        busySince: slot.busySince,
      });
    }

    return result;
  }

  getBusyStatus(sampleId, enabledSamples = [], nowMs = Date.now()) {
    const busyMap = this.getBusyMap(enabledSamples, nowMs);
    return busyMap.get(String(sampleId)) || { isBusy: false, busySince: null };
  }

  reset() {
    this.slots = [];
    this.initialized = false;
  }
}

module.exports = new SampleBusyService();

