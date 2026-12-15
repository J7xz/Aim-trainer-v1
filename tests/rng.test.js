import { test, expect } from 'vitest';
import { createRng, randRange } from '../src/core/rng.js';

test('rng deterministic per seed', () => {
  const a = createRng(7), b = createRng(7);
  for (let i = 0; i < 5; i++) expect(a()).toBe(b());
});

test('different seeds differ', () => {
  expect(createRng(1)()).not.toBe(createRng(2)());
});

test('rng in [0,1)', () => {
  const r = createRng(1);
  for (let i = 0; i < 1000; i++) { const v = r(); expect(v >= 0 && v < 1).toBe(true); }
});

test('randRange stays in range', () => {
  const r = createRng(3);
  for (let i = 0; i < 500; i++) { const v = randRange(r, -2, 5); expect(v >= -2 && v < 5).toBe(true); }
});
