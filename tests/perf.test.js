import { test, expect } from 'vitest';
import { estimateRefreshMs, createPerfGuard } from '../src/game/perf.js';

test('refresh estimate is the median, clamped to 6.9..16.7', () => {
  expect(estimateRefreshMs([16.6, 16.7, 16.8])).toBe(16.7);
  expect(estimateRefreshMs([4, 4, 4])).toBe(6.9);
  expect(estimateRefreshMs([40, 40, 40])).toBe(16.7);
  expect(estimateRefreshMs([8.3, 8.4, 30, 8.3])).toBeCloseTo(8.35, 6);
  expect(estimateRefreshMs([])).toBe(16.7);
});

const feed = (g, slowEvery, n, refresh = 6.9) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(g.record(i % 10 < slowEvery ? 6 : 1, refresh));
  return out;
};

test('never trips before a full window', () => {
  const g = createPerfGuard({ windowFrames: 120 });
  expect(feed(g, 10, 119).some(Boolean)).toBe(false);
});

test('trips with 70% slow frames', () => {
  const g = createPerfGuard();
  expect(feed(g, 7, 120).filter(Boolean)).toHaveLength(1);
});

test('does not trip with 30% slow frames', () => {
  const g = createPerfGuard();
  expect(feed(g, 3, 1000).some(Boolean)).toBe(false);
});

test('trips once only, then false forever', () => {
  const g = createPerfGuard();
  const out = feed(g, 10, 600);
  expect(out.filter(Boolean)).toHaveLength(1);
  expect(out.lastIndexOf(true)).toBe(119);
});

test('slow means work above 75% of the frame budget', () => {
  const g = createPerfGuard();
  // 0.75 × 16.7 = 12.5: 12 ms is not slow, 13 ms is
  for (let i = 0; i < 300; i++) expect(g.record(12, 16.7)).toBe(false);
  let tripped = false;
  for (let i = 0; i < 120; i++) tripped = g.record(13, 16.7) || tripped;
  expect(tripped).toBe(true);
});

test('a GPU-bound laptop trips the guard: low work time but frames arriving at under 2/3 of the refresh rate', () => {
  const g = createPerfGuard();
  let tripped = false;
  for (let i = 0; i < 120; i++) tripped = g.record(1, 16.7, 33.4) || tripped;
  expect(tripped).toBe(true);
});

test('frames on time with low work never trip, and gaps up to 1.5× refresh are fine', () => {
  const g = createPerfGuard();
  for (let i = 0; i < 500; i++) expect(g.record(1, 16.7, i % 2 ? 16.7 : 25)).toBe(false);
});
