import { readJson, writeJson } from '../core/storage.js';

export const SPRAY_KEY = 'lat.spray';
const KEEP = 20; // warm-ups kept
const BASELINE_RUNS = 10; // the usual level is the median of this many recent ready checks
const MIN_RUNS = 3; // below this, no verdict yet
const MARGIN = 5; // ready if within this many points of the usual level
const READY_ROUND = 5; // index of the ready check in a warm-up's rounds

const isScore = (v) => typeof v === 'number' && Number.isFinite(v);
const isEntry = (e) => e && typeof e === 'object' && typeof e.strength === 'string'
  && Array.isArray(e.rounds) && e.rounds.length === 6 && e.rounds.every(isScore);

/** Saved spray warm-ups (oldest first) and practice bests keyed `${roundId}/${strength}`. */
export function loadSprayHistory(storage) {
  const raw = readJson(storage, SPRAY_KEY, null);
  const warmups = Array.isArray(raw?.warmups) ? raw.warmups.filter(isEntry) : [];
  const best = {};
  if (raw?.best && typeof raw.best === 'object' && !Array.isArray(raw.best)) {
    for (const [k, v] of Object.entries(raw.best)) if (isScore(v)) best[k] = v;
  }
  return { warmups, best };
}

export function recordWarmup(storage, entry) {
  const h = loadSprayHistory(storage);
  h.warmups.push(entry);
  writeJson(storage, SPRAY_KEY, { ...h, warmups: h.warmups.slice(-KEEP) });
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/** Judge a ready-check score against the first ready checks saved at the same recoil strength. */
export function verdict(score, history, strength) {
  const mine = history.warmups.filter((e) => e.strength === strength);
  if (mine.length < MIN_RUNS) return { kind: 'baseline', usual: null, count: mine.length };
  const usual = median(mine.slice(-BASELINE_RUNS).map((e) => e.rounds[READY_ROUND]));
  return { kind: score >= usual - MARGIN ? 'ready' : 'notQuite', usual, count: mine.length };
}

export function recordPracticeBest(storage, roundId, strength, score) {
  const h = loadSprayHistory(storage);
  const key = `${roundId}/${strength}`;
  const prev = h.best[key];
  const isNewBest = prev == null || score > prev;
  if (isNewBest) {
    h.best[key] = score;
    writeJson(storage, SPRAY_KEY, h);
  }
  return { best: isNewBest ? score : prev, isNewBest };
}
