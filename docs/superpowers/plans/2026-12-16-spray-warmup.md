# Spray Warm-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Warm-up with a six-round SMG spray-tracking routine (recoil, wide unpredictable targets, damage % score, ready check) and add the spray rounds to Practice.

**Architecture:** A new `src/spray/` folder holds pure, seeded, testable pieces: recoil, target movement, the round table, the spray drill, and saved history with the ready verdict. `src/app/sprayWarmup.js` replaces the old warm-up runner; the state machine gains a `kind` so spray runs skip stage progress. `main.js` wires firing (mouse down/up), applies the recoil offset to the view, and shows the new screens. Stages, star goals and the four existing drills are not touched.

**Tech Stack:** Three.js 0.187, Vite 8, Vitest 5, ES modules, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-spray-warmup-design.md`

## Global Constraints

- No change to the 30-stage ladder, star goals, ranks, the four existing drills or `createStrafeMotion`; `tests/goals.test.js`, `tests/drills.test.js` and `tests/stages.test.js` must pass unmodified.
- No new dependencies, no downloaded assets, no held gun model, no human-shaped targets: targets are the existing `{ kind: 'body', position, height: 1.8 }` figures.
- Fire rate 14 shots/s; magazine 30; automatic reload 1.6 s; no bullet spread.
- Recoil per shot: climb Light 0.10°, Medium 0.16° (default), Heavy 0.24°; sideways step up to ±0.10°, sideways offset bounded to ±1.2°; climb stops growing after 2 s of continuous fire (28 shots); recovers to zero over 0.3 s after release. A round's recoil % multiplies all of these.
- Targets at 10 m (switch round: 10, 12, 14 m); round 5 targets go down after 12 hits.
- Score = damage % = hits ÷ shots a non-stop sprayer fires in the round, rounded to an integer.
- Ready: today ≥ median of the last 10 saved first ready checks at the same recoil strength − 5; fewer than 3 saved → "Building your baseline (n/3)". Only the first ready check of each warm-up is saved; retries are judged but not saved. History keeps the last 20 warm-ups.
- Warm-up and Practice spray runs never write stage progress or stars.
- Storage through `readJson`/`writeJson`; broken storage must not break anything. Seeded RNG (`createRng`) everywhere randomness is used.
- Round length is the existing `DURATION` (45 s).

## Review Focus

1. Mouse released or pointer lock lost while holding fire: firing stops, and resuming does not keep firing until the button is pressed again. (Task 3 test `trigger released stops firing`; Task 8 wires `setTrigger(false)` on lock loss and mouse up anywhere.)
2. A long frame (tab hitch, dt up to 1 s): no more shots than the fire rate and the magazine allow, and reloads still happen. (Task 3 test `one long step never exceeds fire rate or magazine`.)
3. Missing or corrupt `lat.spray` storage: the warm-up runs and shows "Building your baseline (0/3)". (Task 5 test `corrupt storage loads as empty history`.)
4. Changing recoil strength between warm-ups: each strength keeps its own baseline and practice bests. (Task 5 test `baselines are per recoil strength`.)
5. "One more?" after the summary: judged against the same baseline as the first ready check, and nothing new saved. (Task 5 test `verdict ignores today's saved entry`, Task 6 test `retry ready keeps the first ready score`.)

---

### Task 1: Recoil strength setting and recoil model

**Files:**
- Modify: `src/core/settings.js`, `tests/settings.test.js`
- Create: `src/spray/recoil.js`, `tests/recoil.test.js`

**Interfaces:**
- Produces: `loadSettings()` returns `recoil: 'light'|'medium'|'heavy'` (default `'medium'`, anything else → `'medium'`).
- Produces: `RECOIL_CLIMB_DEG = { light: 0.10, medium: 0.16, heavy: 0.24 }`, `createRecoil(strength: string, scale: number, rng) → { kick(): void, update(dt: number, firing: boolean): void, offset: { yaw: number, pitch: number } /* radians */, reset(): void }`.

- [ ] **Step 1: Write the failing tests**

`tests/settings.test.js` (add):
```js
test('recoil strength defaults to medium and rejects junk', () => {
  expect(loadSettings(fakeStorage()).recoil).toBe('medium');
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ recoil: 'heavy' }) })).recoil).toBe('heavy');
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ recoil: 'huge' }) })).recoil).toBe('medium');
});
```
`tests/recoil.test.js`:
```js
import { test, expect } from 'vitest';
import { createRecoil, RECOIL_CLIMB_DEG } from '../src/spray/recoil.js';
import { createRng } from '../src/core/rng.js';
const DEG = Math.PI / 180;
const fire = (r, shots) => { for (let i = 0; i < shots; i++) { r.kick(); r.update(1 / 14, true); } };

test('each shot climbs by the strength times the scale', () => {
  const r = createRecoil('medium', 1, createRng(1));
  r.kick();
  expect(r.offset.pitch).toBeCloseTo(0.16 * DEG, 9);
  const half = createRecoil('heavy', 0.5, createRng(1));
  half.kick();
  expect(half.offset.pitch).toBeCloseTo(0.12 * DEG, 9);
  expect(RECOIL_CLIMB_DEG).toEqual({ light: 0.10, medium: 0.16, heavy: 0.24 });
});
test('climb plateaus after 28 continuous shots', () => {
  const r = createRecoil('medium', 1, createRng(2));
  fire(r, 28); const at28 = r.offset.pitch;
  fire(r, 20);
  expect(at28).toBeCloseTo(28 * 0.16 * DEG, 6);
  expect(r.offset.pitch).toBeCloseTo(at28, 9);
});
test('sideways wander stays within ±1.2° and moves', () => {
  const r = createRecoil('heavy', 1, createRng(3));
  let moved = false;
  for (let i = 0; i < 300; i++) { r.kick(); r.update(1 / 14, true); expect(Math.abs(r.offset.yaw)).toBeLessThanOrEqual(1.2 * DEG + 1e-12); if (r.offset.yaw !== 0) moved = true; }
  expect(moved).toBe(true);
});
test('recovers to zero within 0.3 s of release and restarts the plateau count', () => {
  const r = createRecoil('medium', 1, createRng(4));
  fire(r, 40);
  for (let i = 0; i < 19; i++) r.update(1 / 60, false); // just over 0.3 s
  expect(r.offset.pitch).toBe(0); expect(r.offset.yaw).toBe(0);
  r.kick();
  expect(r.offset.pitch).toBeCloseTo(0.16 * DEG, 9);
});
test('scale 0 means no recoil', () => {
  const r = createRecoil('heavy', 0, createRng(5));
  fire(r, 30);
  expect(r.offset).toEqual({ yaw: 0, pitch: 0 });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/settings.test.js tests/recoil.test.js`
Expected: FAIL — `recoil` is undefined; `../src/spray/recoil.js` not found.

- [ ] **Step 3: Implement**

`loadSettings` gains `recoil: ['light','medium','heavy'].includes(s.recoil) ? s.recoil : 'medium'`.
`createRecoil(strength, scale, rng)` in `src/spray/recoil.js`: `kick()` adds the climb (unless 28 shots since the last full recovery) and a sideways step `randRange(rng, -0.10, 0.10)° × scale`, clamped to ±1.2° × scale; `update(dt, false)` moves both offsets linearly toward 0 at a rate that clears the offset present at release within 0.3 s (store the release offset; reaching zero resets the shot count); `update(dt, true)` does nothing. `reset()` zeroes everything.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run tests/settings.test.js tests/recoil.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/settings.js tests/settings.test.js src/spray/recoil.js tests/recoil.test.js
git commit -m "Add recoil strength setting and recoil model"
```

---

### Task 2: Unpredictable spray target movement

**Files:**
- Create: `src/spray/motion.js`, `tests/sprayMotion.test.js`

**Interfaces:**
- Produces: `createSprayMotion(p, rng, startX?: number) → { position: Vector3, height: number, time: number, turns: number[] /* x where a moving segment changed direction */, edgeTurns: number, update(dt): void }`.
- `p = { distance, halfWidth, speed: [lo, hi], segment: [lo, hi], stopChance, doubleBackChance, jumpChance }`; constants inside the module: height 1.8, stop 0.2–0.5 s, double-back 0.12–0.25 s, jumpVy 4.5, gravity 12.

- [ ] **Step 1: Write the failing tests**

```js
import { test, expect } from 'vitest';
import { createSprayMotion } from '../src/spray/motion.js';
import { createRng } from '../src/core/rng.js';
const HARD = { distance: 10, halfWidth: 9, speed: [3.5, 6], segment: [0.25, 1.0], stopChance: 0.15, doubleBackChance: 0.3, jumpChance: 0.15 };
const run = (p, seed, seconds = 45) => { const m = createSprayMotion(p, createRng(seed)); const xs = []; for (let i = 0; i < seconds * 60; i++) { m.update(1 / 60); xs.push(m.position.x); } return { m, xs }; };
const sd = (a) => { const mu = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - mu) ** 2, 0) / a.length); };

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
  const { xs, m } = run(HARD, 4);
  let still = 0; for (let i = 1; i < xs.length; i++) if (xs[i] === xs[i - 1]) still++;
  expect(still).toBeGreaterThan(30);
  const ys = []; const j = createSprayMotion(HARD, createRng(4)); for (let i = 0; i < 2700; i++) { j.update(1 / 60); ys.push(j.position.y); }
  expect(Math.max(...ys)).toBeGreaterThan(0.3);
});
test('a gentle round never stops or jumps', () => {
  const gentle = { distance: 10, halfWidth: 5, speed: [2, 3], segment: [1.2, 2.0], stopChance: 0, doubleBackChance: 0, jumpChance: 0 };
  const { xs } = run(gentle, 5);
  for (let i = 1; i < xs.length; i++) expect(xs[i]).not.toBe(xs[i - 1]);
});
test('same seed, same path', () => {
  expect(run(HARD, 9).xs).toEqual(run(HARD, 9).xs);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/sprayMotion.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `createSprayMotion` in `src/spray/motion.js`**

Segment machine: when a segment ends, roll `stopChance` → stand still 0.2–0.5 s; else roll `doubleBackChance` (only right after a moving segment) → reverse for 0.12–0.25 s, then resume the previous direction; else a new moving segment with direction random 50/50, speed and duration drawn from the ranges. A jump starts (when grounded) with probability `jumpChance` at the start of a moving segment. Record `turns.push(x)` whenever a moving segment's direction differs from the last moving direction. Hitting ±halfWidth clamps x, records a turn with `edgeTurns++`, and starts a new segment moving inward. `startX` defaults to a random x in ±halfWidth/2.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/sprayMotion.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/spray/motion.js tests/sprayMotion.test.js
git commit -m "Add unpredictable spray target movement"
```

---

### Task 3: Round table and the spray drill

**Files:**
- Create: `src/spray/rounds.js`, `src/spray/drill.js`, `tests/sprayDrill.test.js`

**Interfaces:**
- Consumes: `createRecoil` (Task 1), `createSprayMotion` (Task 2), `createDrillBase`, `DURATION`, `EYE`, `pct` from `src/drills/base.js`, `isOnTarget` from `src/core/aim.js`.
- Produces in `rounds.js`: `ROUNDS: [{ id, name, recoil, targets, motion }]` with ids `'settle','spray1','spray2','spray3','switch'` and names `Settle, Spray 1, Spray 2, Spray 3, Spray switch`, values from the spec's tables (recoil 0, 0.5, 0.8, 1, 1); `getRound(id)` (throws on unknown); `FIRE_RATE = 14`, `MAG = 30`, `RELOAD = 1.6`, `KILL_HITS = 12`; `maxShots(duration: number) → integer` = shots fired by holding the trigger the whole time.
- Produces in `drill.js`: `createSprayDrill(roundId, strength, rng)` → the drill-base object (`id: 'spray'`, `update(dt, aim)`, `done`, `elapsed`, `onTarget`, `drainEvents()`) plus `setTrigger(down: boolean)`, `targets()`, `progress() → number[]` (hits/12 per target in the switch round, else `[]`), `recoilOffset() → { yaw, pitch }`, `ammo() → { left, reloading: number /* 0..1, 0 when not reloading */ }`, `hud() → string`, `result() → { score, display: 'N%', detail: 'Accuracy A% · H hits', stats: { hits, shots, maxShots } }`. Events: `{ type: 'shot' }`, `{ type: 'sprayHit', index, point }`, `{ type: 'sprayKill', index, point }`, `{ type: 'reload' }`.
- Shot order within a step: shots due in this step are fired along the `aim` passed in (which the caller has already offset by `recoilOffset()`), then `recoil.kick()` per shot, then `recoil.update(dt, trigger)`.

- [ ] **Step 1: Write the failing tests**

```js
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
  expect(s.recoilOffset()).toEqual({ yaw: 0, pitch: 0 });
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
```
(The switch test aims at the first target, which recoil does not affect because the test aims the raw ray; the recoil offset is the caller's job.)

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/sprayDrill.test.js`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `rounds.js` and `createSprayDrill`**

Fire timing uses absolute times so the step size never changes the count: `nextShotAt` (drill time). While the trigger is held, fire every shot with `nextShotAt <= time at the end of the step`, each `nextShotAt += 1/14`, stopping when the magazine is empty; an empty magazine starts a 1.6 s reload from the moment of the last shot (emit `reload`) and the next shot is due when it ends. Pressing the trigger after a release sets `nextShotAt = max(nextShotAt, now)`. A hit is `isOnTarget(aim.origin, aim.dir, target)` on the nearest target the ray hits (by distance); `mark(dt, onAnyTarget)` each step. `maxShots(duration)` replays the same timing with the trigger held, without targets. Switch round: per-target hit counts; at 12 emit `sprayKill` and replace that slot with a new motion at the same depth and a random `startX`.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/sprayDrill.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/spray/rounds.js src/spray/drill.js tests/sprayDrill.test.js
git commit -m "Add spray rounds and the spray drill"
```

---

### Task 4: Tune the rounds against simulated players

**Files:**
- Create: `tests/sprayGoals.test.js`
- Modify (values only, if needed): `src/spray/rounds.js`

**Interfaces:**
- Consumes: `createSprayDrill`, `ROUNDS`, `DURATION`, `EYE`, `aimDirection`, `angularOffset` (to aim), `createRng`.

- [ ] **Step 1: Write the tests**

Two bots that drive `view = { yaw, pitch }` and call `d.update(DT, aimFrom(view + d.recoilOffset()))`, trigger held the whole round:
- **Perfect**: each step aims its view at the current first target's centre minus the recoil offset (full compensation).
- **Laggy**: aims at where the target's centre was 150 ms ago, compensates 70% of the recoil offset.

Median score over seeds 1–5 per round type, at `'medium'`:
```js
test('a perfect sprayer scores high everywhere', () => { for (const r of ['settle','spray1','spray2','spray3','switch']) expect(median(perfect, r)).toBeGreaterThanOrEqual(85); });
test('a laggy sprayer does well on Settle and clearly worse on Spray 3', () => {
  expect(median(laggy, 'settle')).toBeGreaterThanOrEqual(60);
  expect(median(laggy, 'settle') - median(laggy, 'spray3')).toBeGreaterThanOrEqual(15);
});
test('laggy scores never rise from Settle to Spray 3', () => {
  const s = ['settle', 'spray1', 'spray2', 'spray3'].map((r) => median(laggy, r));
  for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThanOrEqual(s[i - 1] + 2);
});
test('heavy recoil costs a laggy sprayer more than light', () => {
  expect(median(laggy, 'spray3', 'heavy')).toBeLessThan(median(laggy, 'spray3', 'light'));
});
```
For the switch round both bots aim at the target with the most hits so far (ties: nearest), then the first.

- [ ] **Step 2: Run them**

Run: `npx vitest run tests/sprayGoals.test.js`
Expected: either PASS, or FAIL naming a round whose numbers are off.

- [ ] **Step 3: If any fail, tune only `ROUNDS` motion values** (speeds, segment lengths, chances) within the spec's spirit: wider/faster/more erratic each round. Do not change the recoil constants in Global Constraints, the bots, or the thresholds. Ledger each change as a ruling.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/sprayGoals.test.js src/spray/rounds.js
git commit -m "Check spray rounds against simulated players"
```

---

### Task 5: Spray history and the ready verdict

**Files:**
- Create: `src/spray/history.js`, `tests/sprayHistory.test.js`

**Interfaces:**
- Consumes: `readJson`, `writeJson`.
- Produces: `SPRAY_KEY = 'lat.spray'`; `loadSprayHistory(storage) → { warmups: [{ date: string, strength, rounds: number[6] }], best: { [`${roundId}/${strength}`]: number } }`; `recordWarmup(storage, { date, strength, rounds })` (append, keep last 20); `verdict(score, history, strength) → { kind: 'ready'|'notQuite'|'baseline', usual: number|null, count: number }` where `count` is saved warm-ups at that strength (capped view of the last 10 used for the median); `recordPracticeBest(storage, roundId, strength, score) → { best: number, isNewBest: boolean }`.

- [ ] **Step 1: Write the failing tests**

```js
import { test, expect } from 'vitest';
import { fakeStorage } from './helpers.js';
import { loadSprayHistory, recordWarmup, verdict, recordPracticeBest, SPRAY_KEY } from '../src/spray/history.js';
const w = (ready, strength = 'medium') => ({ date: '2026-12-16', strength, rounds: [90, 80, 70, 60, 50, ready] });

test('empty history', () => {
  expect(loadSprayHistory(fakeStorage())).toEqual({ warmups: [], best: {} });
});
test('corrupt storage loads as empty history', () => {
  expect(loadSprayHistory(fakeStorage({ [SPRAY_KEY]: '{not json' }))).toEqual({ warmups: [], best: {} });
  expect(loadSprayHistory(fakeStorage({ [SPRAY_KEY]: JSON.stringify({ warmups: 'x', best: 3 }) }))).toEqual({ warmups: [], best: {} });
});
test('keeps the last 20 warm-ups', () => {
  const s = fakeStorage();
  for (let i = 0; i < 25; i++) recordWarmup(s, w(i));
  const h = loadSprayHistory(s);
  expect(h.warmups.length).toBe(20);
  expect(h.warmups[0].rounds[5]).toBe(5);
});
test('fewer than 3 at this strength: building the baseline', () => {
  const s = fakeStorage(); recordWarmup(s, w(60)); recordWarmup(s, w(62));
  expect(verdict(99, loadSprayHistory(s), 'medium')).toEqual({ kind: 'baseline', usual: null, count: 2 });
});
test('ready at median − 5 or above, not quite below', () => {
  const s = fakeStorage(); [50, 60, 70].forEach((r) => recordWarmup(s, w(r)));
  const h = loadSprayHistory(s);
  expect(verdict(55, h, 'medium')).toEqual({ kind: 'ready', usual: 60, count: 3 });
  expect(verdict(54, h, 'medium').kind).toBe('notQuite');
});
test('median uses only the last 10 at this strength', () => {
  const s = fakeStorage();
  for (let i = 0; i < 5; i++) recordWarmup(s, w(10));
  for (let i = 0; i < 10; i++) recordWarmup(s, w(80));
  expect(verdict(75, loadSprayHistory(s), 'medium').usual).toBe(80);
});
test('baselines are per recoil strength', () => {
  const s = fakeStorage(); [70, 70, 70].forEach((r) => recordWarmup(s, w(r, 'heavy')));
  expect(verdict(50, loadSprayHistory(s), 'medium').kind).toBe('baseline');
  expect(verdict(50, loadSprayHistory(s), 'heavy').kind).toBe('notQuite');
});
test('verdict ignores today\'s saved entry when given the history from before it', () => {
  const s = fakeStorage(); [60, 60, 60].forEach((r) => recordWarmup(s, w(r)));
  const before = loadSprayHistory(s);
  recordWarmup(s, w(20));
  expect(verdict(56, before, 'medium')).toEqual({ kind: 'ready', usual: 60, count: 3 });
});
test('practice bests per round and strength', () => {
  const s = fakeStorage();
  expect(recordPracticeBest(s, 'spray3', 'medium', 40)).toEqual({ best: 40, isNewBest: true });
  expect(recordPracticeBest(s, 'spray3', 'medium', 30)).toEqual({ best: 40, isNewBest: false });
  expect(recordPracticeBest(s, 'spray3', 'heavy', 20)).toEqual({ best: 20, isNewBest: true });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/sprayHistory.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/spray/history.js`** (median of an even count = mean of the middle two, rounded; entries with a malformed `rounds` array are dropped on load).

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/sprayHistory.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/spray/history.js tests/sprayHistory.test.js
git commit -m "Add spray history and the ready verdict"
```

---

### Task 6: Spray warm-up runner and screen states

**Files:**
- Create: `src/app/sprayWarmup.js`, `tests/sprayWarmup.test.js`
- Modify: `src/app/state.js`, `tests/state.test.js`

**Interfaces:**
- Produces: `WARMUP_STEPS = [{ roundId:'settle', label:'Settle' }, { roundId:'spray1', label:'Spray 1' }, { roundId:'spray2', label:'Spray 2' }, { roundId:'spray3', label:'Spray 3' }, { roundId:'switch', label:'Spray switch' }, { roundId:'spray3', label:'Ready check' }]`; `BREAK_SECONDS = 3`; `createSprayWarmup() → { current(): step|null, isFinished(): boolean, finish(result): void, readyScore(): number|null /* first ready check */, startRetry(): void, finishRetry(result): number /* retry score */, rows(): [{ label, display, detail }] }`.
- State: `INITIAL = { screen:'home', stage:null, warmup:false, kind:'stage' }`. New and changed events:
  - `startWarmup` → `{ screen:'countdown', stage:null, warmup:true, kind:'spray' }` (from home or warmupSummary).
  - `startSpray` (from home, practice is part of home, or sprayResults) → `{ screen:'countdown', stage:null, warmup:false, kind:'spray' }`.
  - `drillDone` → `warmupBreak` if warmup, else `sprayResults` if kind spray, else `results`.
  - `retryReady` (from warmupSummary) → `{ screen:'countdown', stage:null, warmup:true, kind:'spray' }`.
  - `breakDone` with `nextStage` truthy → countdown (keeps kind); falsy → warmupSummary. For spray, main passes `nextStage: true|false`.
  - `home` also from `sprayResults`. `startStage` sets `kind:'stage'`.

- [ ] **Step 1: Write the failing tests**

`tests/sprayWarmup.test.js`:
```js
import { test, expect } from 'vitest';
import { createSprayWarmup, WARMUP_STEPS, BREAK_SECONDS } from '../src/app/sprayWarmup.js';
const res = (score) => ({ score, display: `${score}%`, detail: 'Accuracy 50% · 10 hits' });

test('six steps, last is the ready check on Spray 3', () => {
  expect(WARMUP_STEPS.map((s) => s.roundId)).toEqual(['settle', 'spray1', 'spray2', 'spray3', 'switch', 'spray3']);
  expect(WARMUP_STEPS[5].label).toBe('Ready check');
  expect(BREAK_SECONDS).toBe(3);
});
test('walks the steps and records the ready score', () => {
  const w = createSprayWarmup();
  [90, 80, 70, 60, 50].forEach((s) => w.finish(res(s)));
  expect(w.current().label).toBe('Ready check');
  w.finish(res(58));
  expect(w.isFinished()).toBe(true);
  expect(w.current()).toBe(null);
  expect(w.readyScore()).toBe(58);
  expect(w.rows().map((r) => r.label)).toEqual(WARMUP_STEPS.map((s) => s.label));
  expect(() => w.finish(res(1))).toThrow();
});
test('retry ready keeps the first ready score', () => {
  const w = createSprayWarmup();
  [1, 2, 3, 4, 5, 58].forEach((s) => w.finish(res(s)));
  w.startRetry();
  expect(w.current()).toEqual(WARMUP_STEPS[5]);
  expect(w.finishRetry(res(70))).toBe(70);
  expect(w.readyScore()).toBe(58);
  expect(w.current()).toBe(null);
});
```
`tests/state.test.js`: update the existing expectations to include `kind` (`INITIAL` gains `kind: 'stage'`; `startStage` results gain `kind: 'stage'`; `startWarmup` now gives `{ screen:'countdown', stage:null, warmup:true, kind:'spray' }`), and add:
```js
test('startSpray runs one spray round and ends on sprayResults', () => {
  let s = reduce(INITIAL, { type: 'startSpray' });
  expect(s).toEqual({ screen: 'countdown', stage: null, warmup: false, kind: 'spray' });
  s = reduce(reduce(s, { type: 'countdownDone' }), { type: 'drillDone' });
  expect(s.screen).toBe('sprayResults');
  expect(reduce(s, { type: 'startSpray' }).screen).toBe('countdown');
  expect(reduce(s, { type: 'home' })).toEqual(INITIAL);
});
test('retryReady from the summary runs one more warm-up round', () => {
  const sum = { screen: 'warmupSummary', stage: null, warmup: true, kind: 'spray' };
  expect(reduce(sum, { type: 'retryReady' })).toEqual({ screen: 'countdown', stage: null, warmup: true, kind: 'spray' });
  expect(reduce(INITIAL, { type: 'retryReady' })).toBe(INITIAL);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/sprayWarmup.test.js tests/state.test.js`
Expected: FAIL — module not found; state expectations differ.

- [ ] **Step 3: Implement** `createSprayWarmup` and the reducer changes. Leave `src/app/warmup.js`, its test and `main.js` alone: the old warm-up flow in the browser is broken between this task and Task 8 (its countdown now carries `stage: null`), which is acceptable because Task 8 replaces it; the unit suite stays green.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/sprayWarmup.js src/app/state.js tests/sprayWarmup.test.js tests/state.test.js
git commit -m "Spray warm-up runner and screen states"
```

---

### Task 7: Sounds and screens

**Files:**
- Modify: `src/game/audio.js`, `tests/audio.test.js`, `src/ui/screens.js`, `src/styles.css`

**Interfaces:**
- Produces sounds `'shot'` (short low-passed noise burst ~0.06 s with a low thump, quiet enough for 14/s) and `'reload'` (two short clicks).
- Produces in `screens.js`:
  - `renderHud(root, { title, goals })` with `goals = null` → no score bar or star markers; `update` ignores `scoreValue`. Adds `setAmmo(left, reloading)`: shows `left/30`, or a reload bar filling with `reloading` (0..1).
  - `renderBreak(root, d)` with `d.stars == null` → no star row.
  - `renderSpraySummary(root, { rows:[{label, display, detail}], verdict:{ kind, today, usual, count } }, on:{ again, retry, home })`. Copy: ready → "Ready" and "Today {today}% · usual {usual}%"; notQuite → "Not quite — one more?" with a primary **One more** button (`on.retry`); baseline → "Building your baseline ({count}/3)". Buttons: Again, Home (and One more only for notQuite).
  - `renderSprayResults(root, { title, display, detail, bestDisplay, isNewBest }, on:{ again, home })`.
  - `renderPracticePicker(root, rows, on, sprayRows)` where `sprayRows = [{ roundId, name }]` and `on.pickSpray(roundId)`; a "Spray" heading above those rows.
  - Home: the Warm-up button reads `Warm-up` with small text `spray, 6 rounds, ~6 min`; the settings row gets a `Recoil` select (Light / Medium / Heavy, value `data.recoil`) calling `on.recoil(value)`.
- Pure helper with a test: `verdictText(v) → { headline, line }` in `screens.js`.

- [ ] **Step 1: Write the failing tests**

`tests/audio.test.js`: add `'shot'` and `'reload'` to `NAMES` (the existing tests then require they make sound).
`tests/screens.test.js`:
```js
import { verdictText } from '../src/ui/screens.js';
test('verdict copy', () => {
  expect(verdictText({ kind: 'ready', today: 61, usual: 58, count: 7 })).toEqual({ headline: 'Ready', line: 'Today 61% · usual 58%' });
  expect(verdictText({ kind: 'notQuite', today: 49, usual: 58, count: 7 })).toEqual({ headline: 'Not quite — one more?', line: 'Today 49% · usual 58%' });
  expect(verdictText({ kind: 'baseline', today: 49, usual: null, count: 1 })).toEqual({ headline: 'Building your baseline (1/3)', line: 'Today 49%' });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/audio.test.js tests/screens.test.js`
Expected: FAIL — unknown sounds make no oscillators/sources; `verdictText` not exported.

- [ ] **Step 3: Implement** the sounds, `verdictText` and the screen changes above, in the existing `h()`/`mount()` style and CSS classes.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/audio.js tests/audio.test.js src/ui/screens.js tests/screens.test.js src/styles.css
git commit -m "Spray sounds, HUD ammo, summary, results and practice screens"
```

---

### Task 8: Wire it into the game, check in the browser, update README

**Files:**
- Modify: `src/main.js`, `README.md`
- Delete: `src/app/warmup.js`, `tests/warmup.test.js` (the old runner; `BREAK_SECONDS` now comes from `src/app/sprayWarmup.js`)

**Interfaces:**
- Consumes everything above.

- [ ] **Step 1: Wire `main.js`**
  - `newSprayRound(roundId)`: `drill = createSprayDrill(roundId, settings.recoil, rng)`, reset view/ghosts, `startCountdown()`; `stage = null`. A `spray` object `{ roundId, title }` replaces `stage` for titles (`Warm-up · {label}` or `Practice · {name}`).
  - `startWarmup()`: lock, `warmup = createSprayWarmup()`, `sprayBefore = loadSprayHistory(storage)`, `newSprayRound(warmup.current().roundId)`, dispatch `startWarmup`. `startSprayPractice(roundId)`: lock, `warmup = null`, new round, dispatch `startSpray`.
  - Effective view = `view` + `drill.recoilOffset()` when `drill.id === 'spray'`: use it in `aim()`, `scene.setView` and `onTargetIndex`.
  - Firing: canvas `mousedown` button 0 in drill screen → `drill.setTrigger(true)` for spray (keep `click` for the other drills); `window` `mouseup` button 0 → `setTrigger(false)`; also `setTrigger(false)` on `lockLost`, on pause, and when a round finishes.
  - Events: `shot` → `audio.play('shot')`; `sprayHit` → ghost flash of that target (no popup, no burst) and `audio.play('hit')` at most every 0.1 s; `sprayKill` → ghost + `scene.burst` + `audio.play('kill')`; `reload` → `audio.play('reload')`. Skip the on-target tick for spray.
  - HUD: `renderHud(root, { title, goals: null })` for spray; each frame `hud.setAmmo(...)` from `drill.ammo()`.
  - `finishDrill()` for spray: no `recordStageRun`. Warm-up: `warmup.finish(result)` (or `finishRetry`), break with `stars: null`, `nextName` from the next step's label; after the last step `recordWarmup(storage, { date: today ISO date, strength: settings.recoil, rounds })` **only for the first pass**, then `breakDone` with `nextStage: false`. Summary: `verdict(score, sprayBefore, settings.recoil)` with `today` = the just-finished ready score (first pass or retry); `on.retry` → lock, `warmup.startRetry()`, new round, dispatch `retryReady`. Practice: `recordPracticeBest`, then `sprayResults` screen with Again/Home.
  - Practice picker: pass `ROUNDS.map(r => ({ roundId: r.id, name: r.name }))`; Home data gets `recoil: settings.recoil`, `on.recoil` saves it.
  - Paused screen title and Restart work for spray (restart re-creates the same round).
  - Dev hook: add `trigger(b)` → `drill?.setTrigger?.(b)`.

- [ ] **Step 2: Run the full suite and build**

Run: `npx vitest run` then `npx vite build`
Expected: all PASS; build succeeds.

- [ ] **Step 3: Browser check** (dev server "aim-trainer"; the pane can't capture the mouse, so stub `requestPointerLock`/`pointerLockElement` and drive aim with `__dbg.setView` and `__dbg.trigger`)
  - Home shows the new Warm-up label and the Recoil setting; changing it persists across reload.
  - Warm-up runs all six rounds with breaks; HUD shows ammo and the reload bar; the view climbs while firing and settles after release; summary shows six rows and "Building your baseline (1/3)".
  - After three warm-ups the summary gives Ready or Not quite; One more runs a single round and shows a new verdict; history in `localStorage['lat.spray']` gained exactly one entry per warm-up.
  - Practice → Spray → Spray switch: three targets, kills replace targets; results show best and New best.
  - Stage 1 still plays and awards stars as before; no console errors.

- [ ] **Step 4: Update README** — replace the Warm-up section with the spray routine, the Recoil setting and Practice → Spray.

- [ ] **Step 5: Commit**

```bash
git add src/main.js README.md src/app/warmup.js tests/warmup.test.js
git commit -m "Wire the spray warm-up and spray practice into the game"
```
