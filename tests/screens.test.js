import { test, expect } from 'vitest';
import { starMarkerPositions, verdictText } from '../src/ui/screens.js';

test('star markers sit at goal / g3, with g3 at 90% of the bar', () => {
  expect(starMarkerPositions([25, 50, 100])).toEqual([0.225, 0.45, 0.9]);
});

test('verdict copy', () => {
  expect(verdictText({ kind: 'ready', today: 61, usual: 58, count: 7 })).toEqual({ headline: 'Ready', line: 'Today 61% · usual 58%' });
  expect(verdictText({ kind: 'notQuite', today: 49, usual: 58, count: 7 })).toEqual({ headline: 'Not quite — one more?', line: 'Today 49% · usual 58%' });
  expect(verdictText({ kind: 'baseline', today: 49, usual: null, count: 1 })).toEqual({ headline: 'Building your baseline (1/3)', line: 'Today 49%' });
});
