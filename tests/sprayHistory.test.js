import { test, expect } from 'vitest';
import { fakeStorage } from './helpers.js';
import { loadSprayHistory, recordWarmup, verdict, recordPracticeBest, SPRAY_KEY } from '../src/spray/history.js';

const w = (ready, strength = 'medium') => ({ date: '2026-12-16', strength, rounds: [90, 80, 70, 60, 50, ready] });

test('empty history', () => {
  expect(loadSprayHistory(fakeStorage())).toEqual({ warmups: [], best: {} });
});

test('corrupt storage loads as empty history', () => {
  expect(loadSprayHistory(fakeStorage({ [SPRAY_KEY]: '{not json' }))).toEqual({ warmups: [], best: {} });
  expect(loadSprayHistory(fakeStorage({ [SPRAY_KEY]: JSON.stringify({ warmups: 'x', best: 3 }) }))).toEqual({ warmups: [], best: {} });
});

test('keeps the last 20 warm-ups', () => {
  const s = fakeStorage();
  for (let i = 0; i < 25; i++) recordWarmup(s, w(i));
  const h = loadSprayHistory(s);
  expect(h.warmups.length).toBe(20);
  expect(h.warmups[0].rounds[5]).toBe(5);
});

test('fewer than 3 at this strength: building the baseline', () => {
  const s = fakeStorage();
  recordWarmup(s, w(60)); recordWarmup(s, w(62));
  expect(verdict(99, loadSprayHistory(s), 'medium')).toEqual({ kind: 'baseline', usual: null, count: 2 });
});

test('ready at median − 5 or above, not quite below', () => {
  const s = fakeStorage();
  [50, 60, 70].forEach((r) => recordWarmup(s, w(r)));
  const h = loadSprayHistory(s);
  expect(verdict(55, h, 'medium')).toEqual({ kind: 'ready', usual: 60, count: 3 });
  expect(verdict(54, h, 'medium').kind).toBe('notQuite');
});

test('median uses only the last 10 at this strength', () => {
  const s = fakeStorage();
  for (let i = 0; i < 5; i++) recordWarmup(s, w(10));
  for (let i = 0; i < 10; i++) recordWarmup(s, w(80));
  expect(verdict(75, loadSprayHistory(s), 'medium').usual).toBe(80);
});

test('baselines are per recoil strength', () => {
  const s = fakeStorage();
  [70, 70, 70].forEach((r) => recordWarmup(s, w(r, 'heavy')));
  expect(verdict(50, loadSprayHistory(s), 'medium').kind).toBe('baseline');
  expect(verdict(50, loadSprayHistory(s), 'heavy').kind).toBe('notQuite');
});

test("verdict ignores today's saved entry when given the history from before it", () => {
  const s = fakeStorage();
  [60, 60, 60].forEach((r) => recordWarmup(s, w(r)));
  const before = loadSprayHistory(s);
  recordWarmup(s, w(20));
  expect(verdict(56, before, 'medium')).toEqual({ kind: 'ready', usual: 60, count: 3 });
});

test('practice bests per round and strength', () => {
  const s = fakeStorage();
  expect(recordPracticeBest(s, 'spray3', 'medium', 40)).toEqual({ best: 40, isNewBest: true });
  expect(recordPracticeBest(s, 'spray3', 'medium', 30)).toEqual({ best: 40, isNewBest: false });
  expect(recordPracticeBest(s, 'spray3', 'heavy', 20)).toEqual({ best: 20, isNewBest: true });
});

test('malformed warm-up entries are dropped', () => {
  const raw = { warmups: [w(50), { date: 'x', strength: 'medium', rounds: [1, 2] }, null, w(60)], best: { 'spray3/medium': 'x', 'settle/light': 70 } };
  const h = loadSprayHistory(fakeStorage({ [SPRAY_KEY]: JSON.stringify(raw) }));
  expect(h.warmups.map((e) => e.rounds[5])).toEqual([50, 60]);
  expect(h.best).toEqual({ 'settle/light': 70 });
});
