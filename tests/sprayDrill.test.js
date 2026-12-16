import { test, expect } from 'vitest';
import * as THREE from 'three';
import { createSprayDrill } from '../src/spray/drill.js';
import { ROUNDS, getRound, maxShots, FIRE_RATE, MAG, RELOAD } from '../src/spray/rounds.js';
import { EYE, DURATION } from '../src/drills/base.js';
import { createRng } from '../src/core/rng.js';

const DT = 1 / 60;
const centre = (t) => t.position.clone().add(new THREE.Vector3(0, t.height / 2, 0));
const onFirst = (d) => ({ origin: EYE.clone(), dir: centre(d.targets()[0]).sub(EYE).normalize() });
const sky = () => ({ origin: EYE.clone(), dir: new THREE.Vector3(0, 1, 0) });
const play = (d, s, aimFn) => { for (let i = 0; i < Math.round(s / DT); i++) d.update(DT, aimFn(d)); };
const shots = (d) => d.drainEvents().filter((e) => e.type === 'shot').length;

test('five round types with the spec values', () => {
  expect(ROUNDS.map((r) => r.id)).toEqual(['settle', 'spray1', 'spray2', 'spray3', 'switch']);
  expect(ROUNDS.map((r) => r.recoil)).toEqual([0, 0.5, 0.8, 1, 1]);
  expect(getRound('spray3').motion.halfWidth).toBe(9);
  expect(getRound('switch').targets).toBe(3);
  expect([FIRE_RATE, MAG, RELOAD]).toEqual([14, 30, 1.6]);
  expect(() => getRound('nope')).toThrow();
});

test('no trigger, no shots', () => {
  const d = createSprayDrill('settle', 'medium', createRng(1));
  play(d, 3, onFirst);
  expect(shots(d)).toBe(0);
});

test('holding fires 30 at 14/s, reloads 1.6 s, then fires again', () => {
  const d = createSprayDrill('settle', 'medium', createRng(1));
  d.setTrigger(true);
  play(d, 30 / 14 + 0.01, sky);
  expect(shots(d)).toBe(30);
  expect(d.ammo().left).toBe(0);
  play(d, 1.5, sky);
  expect(shots(d)).toBe(0);
  play(d, 0.2, sky);
  expect(shots(d)).toBeGreaterThan(0);
});

test('holding the whole round fires exactly maxShots', () => {
  const d = createSprayDrill('settle', 'medium', createRng(2));
  d.setTrigger(true);
  play(d, DURATION + 1, sky);
  expect(d.result().stats.shots).toBe(maxShots(DURATION));
  expect(maxShots(DURATION)).toBeGreaterThan(350);
});

test('perfect aim with no recoil scores 100%', () => {
  const d = createSprayDrill('settle', 'medium', createRng(3));
  d.setTrigger(true);
  play(d, DURATION + 1, onFirst);
  expect(d.result().score).toBe(100);
  expect(d.result().display).toBe('100%');
});

test('not firing scores 0; tapping scores low', () => {
  const idle = createSprayDrill('settle', 'medium', createRng(4));
  play(idle, DURATION + 1, onFirst);
  expect(idle.result().score).toBe(0);
  const tap = createSprayDrill('settle', 'medium', createRng(4));
  for (let i = 0; i < Math.round((DURATION + 1) / DT); i++) { tap.setTrigger(i % 30 < 4); tap.update(DT, onFirst(tap)); }
  expect(tap.result().score).toBeLessThan(40);
});

test('trigger released stops firing', () => {
  const d = createSprayDrill('settle', 'medium', createRng(5));
  d.setTrigger(true); play(d, 0.5, sky); d.drainEvents();
  d.setTrigger(false); play(d, 1, sky);
  expect(shots(d)).toBe(0);
});

test('one long step never exceeds fire rate or magazine', () => {
  const d = createSprayDrill('settle', 'medium', createRng(6));
  d.setTrigger(true);
  const perStep = [1, 2, 3].map(() => { d.update(1.0, sky()); return shots(d); });
  expect(perStep).toEqual([14, 14, 2]); // 30th shot at 29/14 s, then the reload
  expect(d.ammo().left).toBe(0);
  expect(d.ammo().reloading).toBeGreaterThan(0);
});

test('recoil offset climbs while firing in a recoil round', () => {
  const d = createSprayDrill('spray3', 'medium', createRng(7));
  d.setTrigger(true); play(d, 1, sky);
  expect(d.recoilOffset().pitch).toBeGreaterThan(0);
  const s = createSprayDrill('settle', 'medium', createRng(7));
  s.setTrigger(true); play(s, 1, sky);
  expect(s.recoilOffset().pitch).toBe(0);
  expect(Math.abs(s.recoilOffset().yaw)).toBe(0);
});

test('switch round: 3 targets; a target goes down after 12 hits and is replaced', () => {
  const d = createSprayDrill('switch', 'medium', createRng(8));
  expect(d.targets().length).toBe(3);
  expect(d.targets().map((t) => -t.position.z)).toEqual([10, 12, 14]);
  d.setTrigger(true);
  let kills = 0;
  for (let i = 0; i < 120 && kills === 0; i++) { d.update(DT, onFirst(d)); kills += d.drainEvents().filter((e) => e.type === 'sprayKill').length; }
  expect(kills).toBe(1);
  expect(d.targets().length).toBe(3);
});
