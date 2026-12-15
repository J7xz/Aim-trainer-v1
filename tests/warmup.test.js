import { test, expect } from 'vitest';
import { createWarmup, WARMUP_ORDER, BREAK_SECONDS } from '../src/app/warmup.js';

const res = (score) => ({ score, display: `${score}`, stats: {} });

test('order and break length', () => {
  expect(WARMUP_ORDER).toEqual(['strafe', 'flick', 'switch', 'micro']);
  expect(BREAK_SECONDS).toBe(3);
});

test('starts at strafe and walks the order', () => {
  const w = createWarmup();
  expect(w.current()).toBe('strafe');
  w.finish(res(1), { best: 1, isNewBest: true });
  expect(w.current()).toBe('flick');
  expect(w.isFinished()).toBe(false);
});

test('finishes after four drills with a summary in order', () => {
  const w = createWarmup();
  [10, 20, 30, 40].forEach((s, i) => w.finish(res(s), { best: s + 5, isNewBest: i === 0 }));
  expect(w.current()).toBe(null);
  expect(w.isFinished()).toBe(true);
  expect(w.summary()).toEqual([
    { drillId: 'strafe', score: 10, display: '10', best: 15, isNewBest: true },
    { drillId: 'flick', score: 20, display: '20', best: 25, isNewBest: false },
    { drillId: 'switch', score: 30, display: '30', best: 35, isNewBest: false },
    { drillId: 'micro', score: 40, display: '40', best: 45, isNewBest: false },
  ]);
});

test('finish after finished throws', () => {
  const w = createWarmup();
  for (let i = 0; i < 4; i++) w.finish(res(i), { best: i, isNewBest: false });
  expect(() => w.finish(res(9), { best: 9, isNewBest: true })).toThrow();
});
