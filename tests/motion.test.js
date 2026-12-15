import { test, expect } from 'vitest';
import * as THREE from 'three';
import { getParams } from '../src/drills/params.js';
import { createStrafeMotion, createWander } from '../src/drills/motion.js';
import { createRng } from '../src/core/rng.js';

const DT = 1 / 60;
const run = (m, seconds, each = () => {}) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) { m.update(DT); each(m); }
};

test('strafe stays in lane over 60 s at hard', () => {
  const p = getParams('strafe', 'hard');
  const m = createStrafeMotion(p, createRng(1));
  run(m, 60, (mm) => {
    expect(Math.abs(mm.position.x)).toBeLessThanOrEqual(p.halfWidth + 1e-6);
    expect(mm.position.y).toBeGreaterThanOrEqual(0);
    expect(mm.position.z).toBe(-p.distance);
  });
});

test('strafe logs reversals and reverses direction', () => {
  const m = createStrafeMotion(getParams('strafe', 'medium'), createRng(2));
  let prevX = m.position.x; let prevDir = 0; let flips = 0;
  run(m, 20, (mm) => {
    const dir = Math.sign(mm.position.x - prevX);
    if (dir !== 0 && prevDir !== 0 && dir !== prevDir) flips++;
    if (dir !== 0) prevDir = dir;
    prevX = mm.position.x;
  });
  const reverses = m.events.filter((e) => e.type === 'reverse').length;
  expect(reverses).toBeGreaterThan(5);
  expect(flips).toBeGreaterThan(5);
});

test('easy never jumps', () => {
  const m = createStrafeMotion(getParams('strafe', 'easy'), createRng(3));
  run(m, 300);
  expect(m.events.some((e) => e.type === 'jump')).toBe(false);
});

test('hard jumps sometimes and lands', () => {
  const m = createStrafeMotion(getParams('strafe', 'hard'), createRng(3));
  let maxY = 0;
  run(m, 120, (mm) => { maxY = Math.max(maxY, mm.position.y); });
  expect(m.events.some((e) => e.type === 'jump')).toBe(true);
  expect(maxY).toBeGreaterThan(0.5);
});

test('hard reverses more often than easy over 60 s', () => {
  const easy = createStrafeMotion(getParams('strafe', 'easy'), createRng(4));
  const hard = createStrafeMotion(getParams('strafe', 'hard'), createRng(4));
  run(easy, 60); run(hard, 60);
  const n = (m) => m.events.filter((e) => e.type === 'reverse').length;
  expect(n(hard)).toBeGreaterThan(n(easy));
});

test('slide lowers height then restores', () => {
  const m = createStrafeMotion(getParams('strafe', 'hard'), createRng(5));
  let guard = 0;
  while (!m.events.some((e) => e.type === 'slide') && guard++ < 60 * 300) m.update(DT);
  expect(m.height).toBe(1.0);
  run(m, 0.5);
  // a new slide could start within 0.5 s only via another reversal; check the timeline instead
  const slides = m.events.filter((e) => e.type === 'slide');
  const last = slides[slides.length - 1];
  if (m.time - last.t > 0.4) expect(m.height).toBe(1.8);
});

test('deterministic for same seed', () => {
  const a = createStrafeMotion(getParams('strafe', 'hard'), createRng(9));
  const b = createStrafeMotion(getParams('strafe', 'hard'), createRng(9));
  run(a, 10); run(b, 10);
  expect(a.position.x).toBe(b.position.x);
});

test('wander stays inside box and moves', () => {
  const center = new THREE.Vector3(0, 1.6, -10);
  const halfExtent = new THREE.Vector3(0.6, 0.4, 0);
  const w = createWander({ speed: 0.8, interval: [0.3, 0.6], center, halfExtent }, createRng(6));
  let moved = 0; let prev = w.position.clone();
  run(w, 60, (ww) => {
    expect(Math.abs(ww.position.x - center.x)).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(Math.abs(ww.position.y - center.y)).toBeLessThanOrEqual(0.4 + 1e-9);
    expect(ww.position.z).toBe(center.z);
    moved += ww.position.distanceTo(prev); prev = ww.position.clone();
  });
  expect(moved).toBeGreaterThan(10);
});

test('params ordered by difficulty', () => {
  expect(getParams('strafe', 'hard').speed).toBeGreaterThan(getParams('strafe', 'easy').speed);
  expect(getParams('micro', 'hard').radius).toBeLessThan(getParams('micro', 'easy').radius);
  expect(getParams('switch', 'hard').killTime).toBeLessThan(getParams('switch', 'easy').killTime);
  expect(getParams('flick', 'hard').outsideViewChance).toBeGreaterThan(0);
  expect(getParams('flick', 'easy').outsideViewChance).toBe(0);
});
