import { readJson, writeJson } from './storage.js';

const KEY = 'lat.scores';
const KEEP = 10;

function loadAll(storage) {
  const all = readJson(storage, KEY, {});
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}

function entry(all, drillId, difficulty) {
  const e = all[`${drillId}:${difficulty}`];
  if (!e || typeof e !== 'object') return { best: null, recent: [] };
  return {
    best: typeof e.best === 'number' ? e.best : null,
    recent: Array.isArray(e.recent) ? e.recent.slice(0, KEEP) : [],
  };
}

export function getStats(storage, drillId, difficulty) {
  return entry(loadAll(storage), drillId, difficulty);
}

export function recordRun(storage, drillId, difficulty, score, date = Date.now()) {
  const all = loadAll(storage);
  const e = entry(all, drillId, difficulty);
  const isNewBest = e.best == null || score > e.best;
  const best = isNewBest ? score : e.best;
  const recent = [{ score, date }, ...e.recent].slice(0, KEEP);
  all[`${drillId}:${difficulty}`] = { best, recent };
  writeJson(storage, KEY, all);
  return { best, isNewBest };
}
