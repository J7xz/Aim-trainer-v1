import { test, expect } from 'vitest';
import * as THREE from 'three';
import { createDrill, DRILLS, DURATION, EYE } from '../src/drills/index.js';
import { createRng } from '../src/core/rng.js';
import { aimDirection } from '../src/core/aim.js';

const DT = 1 / 60;
const center = (t) => (t.kind === 'head' ? t.position.clone() : t.position.clone().add(new THREE.Vector3(0, t.height / 2, 0)));
const aimAt = (t) => ({ origin: EYE.clone(), dir: center(t).sub(EYE).normalize() });
const sky = () => ({ origin: EYE.clone(), dir: new THREE.Vector3(0, 1, 0) });
const play = (d, seconds, aimFn) => { for (let i = 0; i < Math.round(seconds / DT); i++) d.update(DT, aimFn(d)); };

test('DRILLS lists the four drills in order and lasts 45 s', () => {
  expect(DRILLS.map((d) => d.id)).toEqual(['strafe', 'flick', 'switch', 'micro']);
  expect(DURATION).toBe(45);
});

test('every drill ends at 45 s', () => {
  for (const { id } of DRILLS) {
    const d = createDrill(id, 'medium', createRng(1));
    play(d, 46, sky);
    expect(d.done).toBe(true);
    expect(d.elapsed).toBeCloseTo(45, 6);
  }
});

test('strafe: perfect aim scores 100', () => {
  const d = createDrill('strafe', 'easy', createRng(1));
  play(d, 46, (dd) => aimAt(dd.targets()[0]));
  expect(d.result().score).toBe(100);
  expect(d.result().display).toBe('100%');
});

test('strafe: never on target scores 0', () => {
  const d = createDrill('strafe', 'easy', createRng(1));
  play(d, 46, sky);
  expect(d.result().score).toBe(0);
});

test('strafe: off time after a reversal is attributed', () => {
  const d = createDrill('strafe', 'medium', createRng(2));
  play(d, 46, () => ({ origin: EYE.clone(), dir: aimDirection(0, -0.05) }));
  const s = d.result().stats;
  expect(s.offAfterReverse).toBeGreaterThan(0);
  expect(s.offAfterReverse + s.offAfterJumpSlide + s.offOther + s.onTime).toBeCloseTo(45, 6);
});

test('flick: instant hit scores 300 and spawns a new target', () => {
  const d = createDrill('flick', 'easy', createRng(1));
  d.update(0, sky(d));
  const before = d.targets()[0].position.clone();
  d.click(aimAt(d.targets()[0]));
  expect(d.result().score).toBe(300);
  expect(d.targets()[0].position.equals(before)).toBe(false);
});

test('flick: slow hit scores 100 minimum', () => {
  const d = createDrill('flick', 'easy', createRng(1));
  play(d, 2, sky);
  d.click(aimAt(d.targets()[0]));
  expect(d.result().score).toBe(100);
});

test('flick: miss costs 25, floored at 0', () => {
  const d = createDrill('flick', 'easy', createRng(1));
  d.update(DT, sky());
  d.click(sky());
  expect(d.result().score).toBe(0);
  expect(d.result().stats.misses).toBe(1);
  d.click(aimAt(d.targets()[0]));
  const s1 = d.result().score;
  d.click(sky());
  expect(d.result().score).toBe(s1 - 25);
});

test('flick: overshoot and undershoot detected', () => {
  const d = createDrill('flick', 'easy', createRng(1));
  d.update(DT, { origin: EYE.clone(), dir: aimDirection(0, 0) });
  const c = center(d.targets()[0]);
  const toT = c.clone().sub(EYE).normalize();
  const fwd = aimDirection(0, 0);
  const beyond = toT.clone().multiplyScalar(2).sub(fwd).normalize();
  expect(toT.angleTo(fwd)).toBeGreaterThan(0.1); // seed 1 spawns ~30° away
  d.click({ origin: EYE.clone(), dir: beyond });
  const short = fwd.clone().add(toT).normalize();
  d.click({ origin: EYE.clone(), dir: short });
  const s = d.result().stats;
  expect(s.overshoots).toBe(1);
  expect(s.undershoots).toBe(1);
});

test('flick: hard sometimes spawns outside view, easy never', () => {
  const outside = (difficulty) => {
    const d = createDrill('flick', difficulty, createRng(11));
    d.update(DT, sky());
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const p = d.targets()[0].position;
      if (Math.abs(Math.atan2(p.x, -p.z)) * 180 / Math.PI > 44) n++;
      d.click(aimAt(d.targets()[0]));
    }
    return n;
  };
  expect(outside('easy')).toBe(0);
  expect(outside('hard')).toBeGreaterThan(10);
});

test('switch: holding on a target kills it after killTime', () => {
  const d = createDrill('switch', 'easy', createRng(1));
  const first = d.targets()[0];
  const startPos = first.position.clone();
  play(d, 0.65, () => aimAt(first));
  expect(d.result().score).toBe(1);
  expect(d.targets()[0].position.distanceTo(startPos)).toBeGreaterThan(0.5);
});

test('switch: always three targets, and switch time counts', () => {
  const d = createDrill('switch', 'hard', createRng(1));
  play(d, 10, (dd) => aimAt(dd.targets()[0]));
  expect(d.targets()).toHaveLength(3);
  expect(d.result().stats.kills).toBeGreaterThan(5);
  const d2 = createDrill('switch', 'hard', createRng(1));
  play(d2, 1, sky);
  expect(d2.result().stats.switchTime).toBeCloseTo(1, 6);
});

test('micro: target is a head; perfect aim scores 100', () => {
  const d = createDrill('micro', 'hard', createRng(1));
  expect(d.targets()[0].kind).toBe('head');
  play(d, 46, (dd) => aimAt(dd.targets()[0]));
  expect(d.result().score).toBe(100);
});

test('micro: crossing back and forth is counted', () => {
  const d = createDrill('micro', 'easy', createRng(1));
  let i = 0;
  play(d, 5, (dd) => {
    const c = center(dd.targets()[0]);
    c.x += (i++ % 20 < 10 ? 1 : -1) * 0.1;
    return { origin: EYE.clone(), dir: c.sub(EYE).normalize() };
  });
  expect(d.result().stats.crossings).toBeGreaterThan(10);
});

test('strafe/flick/switch targets are bodies', () => {
  for (const id of ['strafe', 'flick', 'switch']) {
    const d = createDrill(id, 'easy', createRng(1));
    d.update(DT, sky());
    for (const t of d.targets()) expect(t.kind).toBe('body');
  }
});

test('click is a no-op outside flick', () => {
  const d = createDrill('strafe', 'easy', createRng(1));
  d.update(DT, sky());
  const before = d.result();
  d.click(aimAt(d.targets()[0]));
  expect(d.result()).toEqual(before);
});

test('update after done changes nothing', () => {
  const d = createDrill('micro', 'easy', createRng(1));
  play(d, 46, sky);
  const before = d.result();
  d.update(1, aimAt(d.targets()[0]));
  expect(d.result()).toEqual(before);
});

test('hud shows live score text', () => {
  const d = createDrill('strafe', 'easy', createRng(1));
  play(d, 1, (dd) => aimAt(dd.targets()[0]));
  expect(d.hud()).toBe('On target: 100%');
});

test('flick: result includes hits, accuracy and average time-to-hit', () => {
  const d = createDrill('flick', 'easy', createRng(1));
  d.update(0.5, sky());
  d.click(aimAt(d.targets()[0]));
  d.click(sky());
  expect(d.result().detail).toBe('1 hit · 50% · 0.50 s avg');
  d.click(aimAt(d.targets()[0]));
  expect(d.result().detail).toBe('2 hits · 67% · 0.25 s avg');
});

test('other drills have no detail line', () => {
  expect(createDrill('strafe', 'easy', createRng(1)).result().detail).toBe('');
});
