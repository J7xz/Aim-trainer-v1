import { test, expect } from 'vitest';
import * as THREE from 'three';
import { createDrill, DRILLS, DURATION, EYE } from '../src/drills/index.js';
import { getStage } from '../src/stages/stages.js';
import { createRng } from '../src/core/rng.js';
import { aimDirection, angularOffset } from '../src/core/aim.js';

const DT = 1 / 60;
const P = (n) => getStage(n).params;
const make = (n, seed = 1) => createDrill(getStage(n).drillId, P(n), createRng(seed));
const center = (t) => (t.kind === 'ball' ? t.position.clone() : t.position.clone().add(new THREE.Vector3(0, t.height / 2, 0)));
const aimAt = (t) => ({ origin: EYE.clone(), dir: center(t).sub(EYE).normalize() });
const sky = () => ({ origin: EYE.clone(), dir: new THREE.Vector3(0, 1, 0) });
const play = (d, seconds, aimFn) => { for (let i = 0; i < Math.round(seconds / DT); i++) d.update(DT, aimFn(d)); };
// first stages of each drill
const S = { strafe: 5, flick: 6, switch: 7, micro: 8 };

test('DRILLS lists the four drills in order and lasts 45 s', () => {
  expect(DRILLS.map((d) => d.id)).toEqual(['strafe', 'flick', 'switch', 'micro']);
  expect(DURATION).toBe(45);
});

test('every drill ends at 45 s', () => {
  for (const n of [5, 6, 7, 8]) {
    const d = make(n);
    play(d, 46, sky);
    expect(d.done).toBe(true);
    expect(d.elapsed).toBeCloseTo(45, 6);
  }
});

test('strafe: perfect aim scores 100, never on target scores 0', () => {
  const a = make(S.strafe); play(a, 46, (dd) => aimAt(dd.targets()[0]));
  expect(a.result()).toMatchObject({ score: 100, display: '100%' });
  const b = make(S.strafe); play(b, 46, sky);
  expect(b.result().score).toBe(0);
});

test('strafe: off time is attributed and windowTime covers it', () => {
  const d = make(13, 2);
  play(d, 46, () => ({ origin: EYE.clone(), dir: aimDirection(0, -0.05) }));
  const s = d.result().stats;
  expect(s.offAfterReverse).toBeGreaterThan(0);
  expect(s.offAfterReverse + s.offAfterJumpSlide + s.offOther + s.onTime).toBeCloseTo(45, 6);
  expect(s.windowTime).toBeGreaterThanOrEqual(s.offAfterReverse);
});

test('strafe with two figures counts either, and they are apart', () => {
  const d = make(17);
  d.update(DT, sky());
  const [a, b] = d.targets();
  expect(d.targets()).toHaveLength(2);
  expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(1.5);
  d.update(DT, aimAt(d.targets()[1]));
  expect(d.onTarget).toBe(true);
});

test('flick: targets are balls held in a height band over 200 spawns', () => {
  const d = make(30, 11);
  d.update(DT, sky());
  for (let i = 0; i < 200; i++) {
    const t = d.targets()[0];
    expect(t.kind).toBe('ball');
    expect(t.position.y).toBeGreaterThanOrEqual(0.8);
    expect(t.position.y).toBeLessThanOrEqual(2.6);
    d.click(aimAt(t));
  }
});

test('flick: instant hit scores 300 and reports a hit event, then a miss', () => {
  const d = make(S.flick);
  d.update(0, sky());
  const t = d.targets()[0];
  const c = t.position.clone();
  d.click(aimAt(t));
  d.click(sky());
  const ev = d.drainEvents();
  expect(ev[0]).toMatchObject({ type: 'hit', points: 300 });
  expect(ev[0].point.distanceTo(c)).toBeLessThan(1e-9);
  expect(ev[1]).toMatchObject({ type: 'miss', points: -25 });
  expect(d.drainEvents()).toEqual([]);
});

test('flick: slow hit scores 100 minimum; misses floor at 0', () => {
  const d = make(S.flick);
  d.update(DT, sky()); d.click(sky());
  expect(d.result().score).toBe(0);
  play(d, 2, sky);
  d.click(aimAt(d.targets()[0]));
  expect(d.result().score).toBe(100);
});

test('flick: combo grows with hits and resets on a miss', () => {
  const d = make(S.flick);
  d.update(DT, sky());
  d.click(aimAt(d.targets()[0])); expect(d.combo).toBe(1);
  d.click(aimAt(d.targets()[0])); expect(d.combo).toBe(2);
  d.click(sky()); expect(d.combo).toBe(0);
});

test('flick: shrink twist halves the radius after 1.5 s of waiting', () => {
  const d = make(14);
  d.update(0, sky());
  const r0 = d.targets()[0].radius;
  play(d, 1.5, sky);
  expect(d.targets()[0].radius).toBeCloseTo(r0 * 0.5, 2);
  play(d, 1, sky);
  expect(d.targets()[0].radius).toBeCloseTo(r0 * 0.5, 2);
});

test('flick: overshoot and undershoot detected', () => {
  const d = make(S.flick);
  d.update(DT, { origin: EYE.clone(), dir: aimDirection(0, 0) });
  const toT = center(d.targets()[0]).sub(EYE).normalize();
  const fwd = aimDirection(0, 0);
  expect(toT.angleTo(fwd)).toBeGreaterThan(0.1);
  d.click({ origin: EYE.clone(), dir: toT.clone().multiplyScalar(2).sub(fwd).normalize() });
  d.click({ origin: EYE.clone(), dir: fwd.clone().add(toT).normalize() });
  expect(d.result().stats).toMatchObject({ overshoots: 1, undershoots: 1 });
});

test('flick: detail line', () => {
  const d = make(S.flick);
  d.update(0.5, sky());
  d.click(aimAt(d.targets()[0]));
  d.click(sky());
  expect(d.result().detail).toBe('1 hit · 50% · 0.50 s avg');
});

test('flick: late stages sometimes spawn outside the view', () => {
  const d = make(30, 11);
  d.update(DT, sky());
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const p = d.targets()[0].position;
    if (Math.abs(Math.atan2(p.x, -p.z)) * 180 / Math.PI > 44) n++;
    d.click(aimAt(d.targets()[0]));
  }
  expect(n).toBeGreaterThan(10);
  const e = make(6, 11); e.update(DT, sky());
  let m = 0;
  for (let i = 0; i < 200; i++) { const p = e.targets()[0].position; if (Math.abs(Math.atan2(p.x, -p.z)) * 180 / Math.PI > 44) m++; e.click(aimAt(e.targets()[0])); }
  expect(m).toBe(0);
});

test('switch: holding on a target kills it, reports a kill, and respawns apart', () => {
  const d = make(S.switch);
  const first = d.targets()[0];
  const killTime = P(S.switch).killTime;
  play(d, killTime + 0.05, () => aimAt(first));
  expect(d.result().score).toBe(1);
  const ev = d.drainEvents();
  expect(ev).toHaveLength(1);
  expect(ev[0].type).toBe('kill');
  const ts = d.targets();
  for (let i = 1; i < ts.length; i++) expect(ts[0].position.distanceTo(ts[i].position)).toBeGreaterThanOrEqual(1.5);
});

test('switch: count twist keeps four targets; respawns stay 1.5 m from the others', () => {
  const d = make(15);
  expect(d.targets()).toHaveLength(4);
  for (let k = 0; k < 20; k++) {
    play(d, P(15).killTime + 0.05, (dd) => aimAt(dd.targets()[0]));
    const ts = d.targets();
    for (let i = 1; i < ts.length; i++) expect(ts[0].position.distanceTo(ts[i].position)).toBeGreaterThanOrEqual(1.5);
  }
  expect(d.targets()).toHaveLength(4);
});

test('switch: switch time counts when off every target', () => {
  const d = make(S.switch); play(d, 1, sky);
  expect(d.result().stats.switchTime).toBeCloseTo(1, 6);
});

test('switch: strafing twist moves targets only sideways', () => {
  const d = make(23);
  const before = d.targets().map((t) => t.position.clone());
  play(d, 0.5, sky);
  d.targets().forEach((t, i) => {
    expect(t.position.z).toBeCloseTo(before[i].z, 9);
    expect(t.position.y).toBeCloseTo(before[i].y, 9);
  });
});

test('micro: target is a ball; perfect aim scores 100', () => {
  const d = make(28);
  expect(d.targets()[0].kind).toBe('ball');
  play(d, 46, (dd) => aimAt(dd.targets()[0]));
  expect(d.result().score).toBe(100);
});

test('micro: ball starts at least 3 radii from the crosshair', () => {
  for (const n of [4, 16, 28]) {
    const d = make(n);
    const t = d.targets()[0];
    const off = angularOffset(EYE, aimDirection(0, 0), t.position);
    const ang = Math.hypot(off.right, off.up);
    const radiusDeg = Math.atan(t.radius / -t.position.z) * 180 / Math.PI;
    expect(ang).toBeGreaterThanOrEqual(3 * radiusDeg - 1e-6);
  }
});

test('micro: depth drift twist moves within -8..-12 m', () => {
  const d = make(16);
  let minZ = 0, maxZ = -100;
  play(d, 30, (dd) => { const z = dd.targets()[0].position.z; minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); return sky(); });
  expect(minZ).toBeGreaterThanOrEqual(-12 - 1e-9);
  expect(maxZ).toBeLessThanOrEqual(-8 + 1e-9);
  expect(maxZ - minZ).toBeGreaterThan(1);
});

test('micro: crossing back and forth is counted', () => {
  const d = make(S.micro);
  let i = 0;
  play(d, 5, (dd) => {
    const c = center(dd.targets()[0]);
    c.x += (i++ % 20 < 10 ? 1 : -1) * 0.1;
    return { origin: EYE.clone(), dir: c.sub(EYE).normalize() };
  });
  expect(d.result().stats.crossings).toBeGreaterThan(10);
});

test('streak counts continuous on-target time and resets', () => {
  const d = make(S.strafe);
  play(d, 1, (dd) => aimAt(dd.targets()[0]));
  expect(d.streak).toBeCloseTo(1, 1);
  d.update(DT, sky());
  expect(d.streak).toBe(0);
  expect(d.onTarget).toBe(false);
});

test('strafe and switch targets are bodies', () => {
  for (const n of [5, 7]) { const d = make(n); d.update(DT, sky()); for (const t of d.targets()) expect(t.kind).toBe('body'); }
});

test('click is a no-op outside flick; update after done changes nothing', () => {
  const d = make(S.strafe); d.update(DT, sky());
  const before = d.result(); d.click(aimAt(d.targets()[0]));
  expect(d.result()).toEqual(before);
  const m = make(S.micro); play(m, 46, sky);
  const r = m.result(); m.update(1, aimAt(m.targets()[0]));
  expect(m.result()).toEqual(r);
});

test('hud shows live score text', () => {
  const d = make(S.strafe); play(d, 1, (dd) => aimAt(dd.targets()[0]));
  expect(d.hud()).toBe('On target: 100%');
});
