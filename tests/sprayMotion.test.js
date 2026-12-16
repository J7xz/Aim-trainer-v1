import { test, expect } from 'vitest';
import { createSprayMotion } from '../src/spray/motion.js';
import { createRng } from '../src/core/rng.js';

const HARD = { distance: 10, halfWidth: 9, speed: [3.5, 6], segment: [0.25, 1.0], stopChance: 0.15, doubleBackChance: 0.3, jumpChance: 0.15 };
const run = (p, seed, seconds = 45) => {
  const m = createSprayMotion(p, createRng(seed));
  const xs = [];
  for (let i = 0; i < seconds * 60; i++) { m.update(1 / 60); xs.push(m.position.x); }
  return { m, xs };
};
const sd = (a) => {
  const mu = a.reduce((s, v) => s + v, 0) / a.length;
  return Math.sqrt(a.reduce((s, v) => s + (v - mu) ** 2, 0) / a.length);
};

test('stays inside ±halfWidth at its distance', () => {
  const { xs, m } = run(HARD, 1);
  expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(9 + 1e-9);
  expect(m.position.z).toBe(-10);
});

test('uses the width: covers at least 70% of the range', () => {
  const { xs } = run(HARD, 2);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.7 * 18);
});

test('turns happen at many different places, rarely at the edge', () => {
  for (const seed of [1, 2, 3]) {
    const { m } = run(HARD, seed);
    expect(m.turns.length).toBeGreaterThan(30);
    expect(sd(m.turns)).toBeGreaterThan(2.5);
    expect(m.edgeTurns / m.turns.length).toBeLessThan(0.2);
  }
});

test('it sometimes stops and sometimes jumps', () => {
  const { xs } = run(HARD, 4);
  let still = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] === xs[i - 1]) still++;
  expect(still).toBeGreaterThan(30);
  const j = createSprayMotion(HARD, createRng(4));
  const ys = [];
  for (let i = 0; i < 2700; i++) { j.update(1 / 60); ys.push(j.position.y); }
  expect(Math.max(...ys)).toBeGreaterThan(0.3);
});

test('a gentle round never stops or jumps', () => {
  const gentle = { distance: 10, halfWidth: 5, speed: [2, 3], segment: [1.2, 2.0], stopChance: 0, doubleBackChance: 0, jumpChance: 0 };
  const { xs, m } = run(gentle, 5);
  for (let i = 1; i < xs.length; i++) expect(xs[i]).not.toBe(xs[i - 1]);
  expect(m.position.y).toBe(0);
});

test('same seed, same path', () => {
  expect(run(HARD, 9).xs).toEqual(run(HARD, 9).xs);
});
