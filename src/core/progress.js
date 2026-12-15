import { readJson, writeJson } from './storage.js';

const KEY = 'lat.progress';
export const STAGE_COUNT = 30;

export const RANKS = [
  { name: 'Recruit', min: 0 },
  { name: 'Cadet', min: 10 },
  { name: 'Marksman', min: 25 },
  { name: 'Sharpshooter', min: 40 },
  { name: 'Elite', min: 60 },
  { name: 'Legend', min: 80 },
];

const blank = () => ({ bestScore: null, stars: 0 });

function clean(e) {
  if (!e || typeof e !== 'object') return blank();
  const stars = Number.isInteger(e.stars) && e.stars >= 0 && e.stars <= 3 ? e.stars : 0;
  const bestScore = typeof e.bestScore === 'number' && Number.isFinite(e.bestScore) ? e.bestScore : null;
  return { bestScore, stars };
}

export function loadProgress(storage) {
  const raw = readJson(storage, KEY, []);
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: STAGE_COUNT }, (_, i) => clean(arr[i]));
}

export function starsFor(score, goals) {
  return goals.filter((g) => score >= g).length;
}

/** Stage n is unlocked when every stage before it has at least one star. */
export function isUnlocked(progress, n) {
  for (let i = 1; i < n; i++) if (progress[i - 1].stars < 1) return false;
  return n >= 1 && n <= STAGE_COUNT;
}

const highestUnlocked = (p) => {
  let n = 1;
  while (n < STAGE_COUNT && p[n - 1].stars >= 1) n++;
  return n;
};

export const totalStars = (progress) => progress.reduce((sum, s) => sum + s.stars, 0);

export function rankFor(total) {
  let i = 0;
  while (i + 1 < RANKS.length && total >= RANKS[i + 1].min) i++;
  return { name: RANKS[i].name, min: RANKS[i].min, nextMin: RANKS[i + 1]?.min ?? null };
}

export function continueStage(progress) {
  const top = highestUnlocked(progress);
  for (let n = 1; n <= top; n++) if (progress[n - 1].stars === 0) return n;
  return top;
}

export function recordStageRun(storage, n, score, goals) {
  const progress = loadProgress(storage);
  const before = progress[n - 1];
  const rankBefore = rankFor(totalStars(progress));
  const topBefore = highestUnlocked(progress);
  const runStars = starsFor(score, goals);
  const isNewBest = before.bestScore == null || score > before.bestScore;
  progress[n - 1] = {
    bestScore: isNewBest ? score : before.bestScore,
    stars: Math.max(before.stars, runStars),
  };
  writeJson(storage, KEY, progress);
  const topAfter = highestUnlocked(progress);
  return {
    stars: progress[n - 1].stars,
    runStars,
    bestScore: progress[n - 1].bestScore,
    isNewBest,
    starsBefore: before.stars,
    newlyUnlocked: topAfter > topBefore ? topAfter : null,
    rankBefore,
    rankAfter: rankFor(totalStars(progress)),
  };
}
