import { test, expect } from 'vitest';
import { createRecoil, RECOIL_CLIMB_DEG } from '../src/spray/recoil.js';
import { createRng } from '../src/core/rng.js';

const DEG = Math.PI / 180;
const fire = (r, shots) => { for (let i = 0; i < shots; i++) { r.kick(); r.update(1 / 14, true); } };

test('each shot climbs by the strength times the scale', () => {
  const r = createRecoil('medium', 1, createRng(1));
  r.kick();
  expect(r.offset.pitch).toBeCloseTo(0.32 * DEG, 9);
  const half = createRecoil('heavy', 0.5, createRng(1));
  half.kick();
  expect(half.offset.pitch).toBeCloseTo(0.225 * DEG, 9);
  expect(RECOIL_CLIMB_DEG).toEqual({ light: 0.22, medium: 0.32, heavy: 0.45 });
});

test('climb plateaus after 28 continuous shots', () => {
  const r = createRecoil('medium', 1, createRng(2));
  fire(r, 28);
  const at28 = r.offset.pitch;
  fire(r, 20);
  expect(at28).toBeCloseTo(28 * 0.32 * DEG, 6);
  expect(r.offset.pitch).toBeCloseTo(at28, 9);
});

test('sideways wander stays within ±1.2° and moves', () => {
  const r = createRecoil('heavy', 1, createRng(3));
  let moved = false;
  for (let i = 0; i < 300; i++) {
    r.kick(); r.update(1 / 14, true);
    expect(Math.abs(r.offset.yaw)).toBeLessThanOrEqual(1.2 * DEG + 1e-12);
    if (r.offset.yaw !== 0) moved = true;
  }
  expect(moved).toBe(true);
});

test('recovers to zero within 0.3 s of release and restarts the plateau count', () => {
  const r = createRecoil('medium', 1, createRng(4));
  fire(r, 40);
  for (let i = 0; i < 19; i++) r.update(1 / 60, false); // just over 0.3 s
  expect(r.offset.pitch).toBe(0);
  expect(r.offset.yaw).toBe(0);
  r.kick();
  expect(r.offset.pitch).toBeCloseTo(0.32 * DEG, 9);
});

test('scale 0 means no recoil', () => {
  const r = createRecoil('heavy', 0, createRng(5));
  fire(r, 30);
  expect(r.offset.pitch).toBe(0);
  expect(Math.abs(r.offset.yaw)).toBe(0);
});
