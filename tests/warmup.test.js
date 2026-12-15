import { test, expect } from 'vitest';
import { createWarmup, BREAK_SECONDS } from '../src/app/warmup.js';

const res = (score) => ({ score, display: `${score}`, detail: '', stats: {} });
const rec = (stars, bestScore) => ({ stars, runStars: stars, bestScore, isNewBest: false });

test('break length', () => { expect(BREAK_SECONDS).toBe(3); });

test('walks the given stages in order', () => {
  const w = createWarmup([1, 2, 3, 4]);
  expect(w.current()).toBe(1);
  w.finish(res(10), rec(1, 10));
  expect(w.current()).toBe(2);
  expect(w.isFinished()).toBe(false);
});

test('finishes after four stages with stars and drill in the summary', () => {
  const w = createWarmup([5, 2, 3, 8]);
  [10, 20, 30, 40].forEach((s, i) => w.finish(res(s), rec(i, s + 5)));
  expect(w.current()).toBe(null);
  expect(w.isFinished()).toBe(true);
  expect(w.summary()).toEqual([
    { stage: 5, drillId: 'strafe', score: 10, display: '10', stars: 0, bestScore: 15 },
    { stage: 2, drillId: 'flick', score: 20, display: '20', stars: 1, bestScore: 25 },
    { stage: 3, drillId: 'switch', score: 30, display: '30', stars: 2, bestScore: 35 },
    { stage: 8, drillId: 'micro', score: 40, display: '40', stars: 3, bestScore: 45 },
  ]);
});

test('finish after finished throws', () => {
  const w = createWarmup([1, 2, 3, 4]);
  for (let i = 0; i < 4; i++) w.finish(res(i), rec(0, i));
  expect(() => w.finish(res(9), rec(0, 9))).toThrow();
});
