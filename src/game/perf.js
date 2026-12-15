const MIN_REFRESH_MS = 6.9; // 144 Hz
const MAX_REFRESH_MS = 16.7; // 60 Hz

/** The screen's frame interval: median of measured rAF intervals, clamped to 144..60 Hz. */
export function estimateRefreshMs(intervalsMs) {
  if (!intervalsMs.length) return MAX_REFRESH_MS;
  const s = [...intervalsMs].sort((a, b) => a - b);
  const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  return Math.min(MAX_REFRESH_MS, Math.max(MIN_REFRESH_MS, m));
}

/**
 * Watches frames. A frame is slow when its CPU work used over `budgetShare` of the frame interval, or when it
 * arrived more than `gapShare` × the interval after the previous one (the GPU or the browser can't keep up,
 * which CPU timing alone doesn't see). `record` returns true exactly once: the first time more than
 * `slowShare` of the last `windowFrames` frames were slow. Then false forever.
 */
export function createPerfGuard({ windowFrames = 120, slowShare = 0.5, budgetShare = 0.75, gapShare = 1.5 } = {}) {
  const slow = new Uint8Array(windowFrames);
  let count = 0;
  let slowCount = 0;
  let tripped = false;
  return {
    record(workMs, refreshMs, gapMs = 0) {
      if (tripped) return false;
      const i = count % windowFrames;
      if (count >= windowFrames) slowCount -= slow[i];
      slow[i] = workMs > budgetShare * refreshMs || gapMs > gapShare * refreshMs ? 1 : 0;
      slowCount += slow[i];
      count++;
      if (count >= windowFrames && slowCount > slowShare * windowFrames) {
        tripped = true;
        return true;
      }
      return false;
    },
  };
}
