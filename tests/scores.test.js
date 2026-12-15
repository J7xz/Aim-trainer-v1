import { test, expect } from 'vitest';
import { recordRun, getStats } from '../src/core/scores.js';
import { fakeStorage } from './helpers.js';

test('first run is a new best', () => {
  expect(recordRun(fakeStorage(), 'strafe', 'easy', 50, 1)).toEqual({ best: 50, isNewBest: true });
});

test('lower score keeps best', () => {
  const s = fakeStorage();
  recordRun(s, 'strafe', 'easy', 50, 1);
  expect(recordRun(s, 'strafe', 'easy', 40, 2)).toEqual({ best: 50, isNewBest: false });
});

test('equal score is not a new best', () => {
  const s = fakeStorage();
  recordRun(s, 'strafe', 'easy', 50, 1);
  expect(recordRun(s, 'strafe', 'easy', 50, 2).isNewBest).toBe(false);
});

test('keeps only last 10, newest first', () => {
  const s = fakeStorage();
  for (let i = 0; i < 12; i++) recordRun(s, 'flick', 'hard', i, i);
  const st = getStats(s, 'flick', 'hard');
  expect(st.recent).toHaveLength(10);
  expect(st.recent[0]).toEqual({ score: 11, date: 11 });
  expect(st.best).toBe(11);
});

test('difficulties are tracked separately', () => {
  const s = fakeStorage();
  recordRun(s, 'switch', 'easy', 80, 1);
  expect(getStats(s, 'switch', 'hard')).toEqual({ best: null, recent: [] });
  expect(recordRun(s, 'switch', 'hard', 10, 2).isNewBest).toBe(true);
});

test('empty stats', () => {
  expect(getStats(fakeStorage(), 'micro', 'easy')).toEqual({ best: null, recent: [] });
});

test('corrupt scores JSON returns empty stats and recording still works', () => {
  const s = fakeStorage({ 'lat.scores': 'xx' });
  expect(getStats(s, 'micro', 'easy')).toEqual({ best: null, recent: [] });
  expect(recordRun(s, 'micro', 'easy', 5, 1)).toEqual({ best: 5, isNewBest: true });
});
