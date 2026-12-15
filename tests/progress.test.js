import { test, expect } from 'vitest';
import {
  STAGE_COUNT, loadProgress, starsFor, recordStageRun, isUnlocked, totalStars, RANKS, rankFor, continueStage,
} from '../src/core/progress.js';
import { fakeStorage } from './helpers.js';

const G = [40, 60, 80];

test('fresh progress: 30 unplayed stages, only stage 1 unlocked', () => {
  const p = loadProgress(fakeStorage());
  expect(STAGE_COUNT).toBe(30);
  expect(p).toHaveLength(30);
  expect(p.every((s) => s.stars === 0 && s.bestScore === null)).toBe(true);
  expect(isUnlocked(p, 1)).toBe(true);
  expect(isUnlocked(p, 2)).toBe(false);
});

test('starsFor thresholds', () => {
  expect([starsFor(9, [10, 20, 30]), starsFor(10, [10, 20, 30]), starsFor(25, [10, 20, 30]), starsFor(30, [10, 20, 30])]).toEqual([0, 1, 2, 3]);
});

test('1 star unlocks the next stage and reports it', () => {
  const s = fakeStorage();
  const r = recordStageRun(s, 1, 50, G);
  expect(r).toMatchObject({ stars: 1, bestScore: 50, isNewBest: true, starsBefore: 0, newlyUnlocked: 2 });
  expect(isUnlocked(loadProgress(s), 2)).toBe(true);
  expect(recordStageRun(s, 1, 55, G).newlyUnlocked).toBe(null);
});

test('0 stars unlocks nothing', () => {
  const s = fakeStorage();
  expect(recordStageRun(s, 1, 10, G)).toMatchObject({ stars: 0, newlyUnlocked: null });
});

test('stars and best never go down', () => {
  const s = fakeStorage();
  recordStageRun(s, 1, 80, G);
  const r = recordStageRun(s, 1, 10, G);
  expect(r).toMatchObject({ stars: 3, runStars: 0, bestScore: 80, isNewBest: false, starsBefore: 3 });
});

test('stars on a locked stage are kept but unlock nothing until the chain reaches it', () => {
  const s = fakeStorage();
  const r = recordStageRun(s, 3, 999, [1, 2, 3]);
  expect(r.newlyUnlocked).toBe(null);
  let p = loadProgress(s);
  expect(p[2].stars).toBe(3);
  expect(isUnlocked(p, 3)).toBe(false);
  expect(isUnlocked(p, 4)).toBe(false);
  recordStageRun(s, 1, 999, [1, 2, 3]);
  const r2 = recordStageRun(s, 2, 999, [1, 2, 3]);
  expect(r2.newlyUnlocked).toBe(4); // 3 and 4 open together; report the furthest
  p = loadProgress(s);
  expect(isUnlocked(p, 4)).toBe(true);
  expect(isUnlocked(p, 5)).toBe(false);
});

test('rank fields and rankFor boundaries', () => {
  expect(RANKS.map((r) => r.name)).toEqual(['Recruit', 'Cadet', 'Marksman', 'Sharpshooter', 'Elite', 'Legend']);
  expect(rankFor(9).name).toBe('Recruit');
  expect(rankFor(10).name).toBe('Cadet');
  expect(rankFor(80)).toEqual({ name: 'Legend', min: 80, nextMin: null });
  expect(rankFor(41)).toEqual({ name: 'Sharpshooter', min: 40, nextMin: 60 });
});

test('recordStageRun reports rank before and after', () => {
  const s = fakeStorage();
  for (let n = 1; n <= 3; n++) recordStageRun(s, n, 999, [1, 2, 3]);
  const r = recordStageRun(s, 4, 999, [1, 2, 3]);
  expect(r.rankBefore.name).toBe('Recruit');
  expect(r.rankAfter.name).toBe('Cadet');
  expect(totalStars(loadProgress(s))).toBe(12);
});

test('continueStage: first unplayed unlocked, else highest unlocked', () => {
  const s = fakeStorage();
  expect(continueStage(loadProgress(s))).toBe(1);
  for (let n = 1; n <= 5; n++) recordStageRun(s, n, 999, [1, 2, 3]);
  expect(continueStage(loadProgress(s))).toBe(6);
  for (let n = 6; n <= 30; n++) recordStageRun(s, n, 999, [1, 2, 3]);
  expect(continueStage(loadProgress(s))).toBe(30);
});

test('continueStage never offers a locked stage even when a later one has stars', () => {
  const s = fakeStorage();
  recordStageRun(s, 1, 999, [1, 2, 3]);
  recordStageRun(s, 2, 0, [1, 2, 3]); // failed stage 2
  recordStageRun(s, 3, 999, [1, 2, 3]); // starred via practice, still locked
  expect(continueStage(loadProgress(s))).toBe(2);
});

test('corrupt progress JSON reads as fresh', () => {
  const p = loadProgress(fakeStorage({ 'lat.progress': '{oops' }));
  expect(p.every((x) => x.stars === 0)).toBe(true);
});

test('malformed entries are sanitised', () => {
  const p = loadProgress(fakeStorage({ 'lat.progress': JSON.stringify([{ stars: 7, bestScore: 'x' }, null]) }));
  expect(p[0]).toEqual({ stars: 0, bestScore: null });
  expect(p).toHaveLength(30);
});
