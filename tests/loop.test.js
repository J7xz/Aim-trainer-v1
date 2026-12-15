import { test, expect } from 'vitest';
import { clampDt } from '../src/game/loop.js';

test('clampDt converts ms to s and clamps to [0, 0.1]', () => {
  expect(clampDt(16)).toBeCloseTo(0.016);
  expect(clampDt(5000)).toBe(0.1);
  expect(clampDt(-3)).toBe(0);
  expect(clampDt(NaN)).toBe(0);
});
