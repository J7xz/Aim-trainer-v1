# Light Aim Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-based, first-person 3D aim trainer with four drills (Strafe Track, Flick, Switch, Micro), a Warm-up, 360° sensitivity calibration and locally saved scores. It must be small enough to open instantly and run smoothly on weak laptops.

**Architecture:** All game rules live in pure ES modules with no DOM: storage, aim math, motion, drills, scoring, hints, warm-up and app state. They are unit-tested with Vitest in Node. A thin layer then connects those rules to the browser: Three.js rendering, Pointer Lock input, the frame loop and DOM screens. That layer is verified in a real browser. Vite builds the result to static files in `dist/`.

**Tech Stack:** JavaScript (ES modules), Three.js (only runtime dependency), Vite (dev server + static build), Vitest (tests).

**Spec:** `docs/superpowers/specs/2026-12-15-aim-trainer-design.md`

## Global Constraints

- Desktop browsers, mouse only. It must work in current Chrome, Edge and Firefox.
- Three.js is the only runtime dependency. The output is static files (`dist/`), hostable on GitHub Pages.
- The total download must stay under ~1 MB, and the page must be usable in under ~2 s on an ordinary connection.
- The page must not stutter on an integrated-graphics laptop: keep the 60 fps target, a plain room and low-poly targets, and no shadows or post-processing.
- Raw mouse deltas go straight to the camera. There is no smoothing and no acceleration in code.
- Every drill lasts **45 s**. The difficulty levels are `easy | medium | hard`, the default is `easy`, and one global difficulty setting applies to all drills.
- The player stands still. There is no WASD.
- Targets: **whole body** in Strafe Track, Flick and Switch, and a **head-sized** target in Micro.
- Default FOV is **90**, read as horizontal at 16:9.
- All saved data stays in localStorage. Nothing is sent anywhere.
- Copy is fixed by the spec. Raw-input tip: "For accurate aim, turn off Enhance pointer precision in Windows mouse settings, or use Chrome/Edge." Calibration offer: "Match your game's sensitivity, about 1 min".

## Review Focus

1. **Pointer lock is lost mid-drill** (Alt-Tab, Esc, focus loss). The drill must pause with the timer frozen, not keep running. This is covered by the Task 8 app-state tests.
2. **A huge frame gap after the tab was hidden.** The timer and motion must not jump forward. Frame delta is clamped to 0.1 s (Task 7 `clampDt` test).
3. **localStorage is unavailable or holds corrupt JSON** (private mode, manual edits). The app must load with defaults and not crash (Task 1 tests).
4. **The window is resized or enters/leaves fullscreen.** The camera aspect and FOV must update so targets keep the correct size (Task 2 FOV test + Task 7 resize check).
5. **The `unadjustedMovement` pointer-lock request is rejected or unsupported** (Firefox returns no promise, Chrome may throw `NotSupportedError`). The app must retry plain lock and mark the input as non-raw (Task 7 `requestLock` test with a fake element).

---

## File Structure

```
index.html                    page shell, canvas, UI root
package.json                  scripts: dev, build, test
vite.config.js                base: './' for static hosting
src/main.js                   wires everything together (no logic of its own)
src/styles.css                plain, muted UI styles
src/core/storage.js           safe localStorage wrapper
src/core/settings.js          settings load/save, active sensitivity
src/core/scores.js            best + last 10 runs per drill/difficulty
src/core/rng.js               seeded random
src/core/aim.js               look math, FOV conversion, ray-vs-target tests
src/drills/params.js          difficulty table for every drill
src/drills/motion.js          target movement (strafe, wander)
src/drills/strafeTrack.js     drill logic
src/drills/flick.js           drill logic
src/drills/switch.js          drill logic
src/drills/micro.js           drill logic
src/drills/index.js           createDrill(id, difficulty, rng), DRILLS list
src/drills/hints.js           hint rules
src/app/warmup.js             warm-up sequence
src/app/state.js              app state machine (screens, pause)
src/game/scene.js             Three.js room, camera, target meshes
src/game/input.js             pointer lock + mouse deltas
src/game/loop.js              requestAnimationFrame loop, dt clamp
src/ui/screens.js             home, HUD, pause, results, calibration, warm-up DOM
tests/*.test.js               one per pure module
```

Shared types (JSDoc):

```js
/** @typedef {'easy'|'medium'|'hard'} Difficulty */
/** @typedef {'strafe'|'flick'|'switch'|'micro'} DrillId */
/** @typedef {{kind:'body', position:THREE.Vector3, height:number} | {kind:'head', position:THREE.Vector3, radius:number}} Target
 *  body: position = centre of feet; box is 0.5 wide × height tall × 0.5 deep. head: position = sphere centre. */
/** @typedef {{score:number, display:string, stats:object}} DrillResult */
```

The camera sits at `(0, 1.6, 0)` and looks down −Z when yaw = 0 and pitch = 0.

---

### Task 1: Project setup, storage, settings, scores

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `.gitignore`, `src/core/storage.js`, `src/core/settings.js`, `src/core/scores.js`
- Test: `tests/settings.test.js`, `tests/scores.test.js`

**Interfaces:**
- Produces:
  - `safeStorage(): Storage-like` returns `window.localStorage` if usable (a test write succeeds), otherwise an in-memory object with `getItem/setItem/removeItem`.
  - `readJson(storage, key, fallback)` returns the parsed value, or `fallback` on missing or invalid JSON. `writeJson(storage, key, value)` swallows write errors.
  - `DEFAULT_SENS = 0.05` (degrees per mouse count).
  - `loadSettings(storage) -> {sensRaw:number|null, sensNonRaw:number|null, fovH:number, difficulty:Difficulty, calibrationOffered:boolean, rawTipShown:boolean}` under key `lat.settings`. Missing or invalid fields fall back to defaults (`null, null, 90, 'easy', false, false`).
  - `saveSettings(storage, settings)`.
  - `activeSensitivity(settings, isRaw) -> {value:number, needsRecalibration:boolean}`.
  - `recordRun(storage, drillId, difficulty, score, date = Date.now()) -> {best:number, isNewBest:boolean}` under key `lat.scores`. It keeps the 10 most recent runs.
  - `getStats(storage, drillId, difficulty) -> {best:number|null, recent:Array<{score:number, date:number}>}`. `recent` is newest first.

- [ ] **Step 1: Set up the project.** Run `node --version` (needs ≥ 18), `git init`, `npm init -y`, `npm install three`, and `npm install -D vite vitest`. Add the scripts `"dev": "vite"`, `"build": "vite build"`, `"test": "vitest run"` and set `"type": "module"`. In `vite.config.js` set `base: './'`. `.gitignore`: `node_modules`, `dist`. `index.html`: `<canvas id="view">`, `<div id="ui">`, a script module `src/main.js` (empty file for now).

- [ ] **Step 2: Write failing tests**

```js
// tests/settings.test.js — use a fake storage: a Map wrapped with getItem/setItem/removeItem
test('defaults when nothing saved', () => {
  expect(loadSettings(fake())).toEqual({ sensRaw: null, sensNonRaw: null, fovH: 90,
    difficulty: 'easy', calibrationOffered: false, rawTipShown: false });
});
test('corrupt JSON falls back to defaults', () => {
  const s = fake({ 'lat.settings': '{not json' });
  expect(loadSettings(s).difficulty).toBe('easy');
});
test('invalid field values fall back individually', () => {
  const s = fake({ 'lat.settings': JSON.stringify({ difficulty: 'insane', fovH: 100 }) });
  const r = loadSettings(s);
  expect(r.difficulty).toBe('easy'); expect(r.fovH).toBe(100);
});
test('save then load round-trips', () => { /* saveSettings then loadSettings equal */ });
test('activeSensitivity uses matching mode', () => {
  expect(activeSensitivity({ sensRaw: 0.03, sensNonRaw: 0.04 }, true))
    .toEqual({ value: 0.03, needsRecalibration: false });
});
test('activeSensitivity flags recalibration when only other mode is calibrated', () => {
  expect(activeSensitivity({ sensRaw: 0.03, sensNonRaw: null }, false))
    .toEqual({ value: 0.03, needsRecalibration: true });
});
test('activeSensitivity default when uncalibrated', () => {
  expect(activeSensitivity({ sensRaw: null, sensNonRaw: null }, true))
    .toEqual({ value: DEFAULT_SENS, needsRecalibration: false });
});
test('safeStorage falls back to memory when localStorage throws', () => {
  /* stub globalThis.localStorage with setItem that throws; safeStorage() still stores and reads */
});

// tests/scores.test.js
test('first run is a new best', () => {
  expect(recordRun(s, 'strafe', 'easy', 50, 1)).toEqual({ best: 50, isNewBest: true });
});
test('lower score keeps best', () => {
  recordRun(s, 'strafe', 'easy', 50, 1);
  expect(recordRun(s, 'strafe', 'easy', 40, 2)).toEqual({ best: 50, isNewBest: false });
});
test('keeps only last 10, newest first', () => {
  for (let i = 0; i < 12; i++) recordRun(s, 'flick', 'hard', i, i);
  const st = getStats(s, 'flick', 'hard');
  expect(st.recent).toHaveLength(10); expect(st.recent[0].score).toBe(11); expect(st.best).toBe(11);
});
test('difficulties are tracked separately', () => { /* easy best does not affect hard */ });
test('empty stats', () => { expect(getStats(s, 'micro', 'easy')).toEqual({ best: null, recent: [] }); });
test('corrupt scores JSON returns empty stats', () => { /* 'lat.scores': 'xx' → best null */ });
```

- [ ] **Step 3: Run `npm test`.** Expected: FAIL (modules not found).
- [ ] **Step 4: Implement** `storage.js`, `settings.js` and `scores.js` to the interfaces above. Valid difficulty is one of the three strings. Valid `fovH` is a number in [60, 130]. Valid sensitivity is a positive number or null.
- [ ] **Step 5: Run `npm test`.** Expected: all PASS.
- [ ] **Step 6: Commit** `git add -A && git commit -m "Set up project with settings and score storage"`

---

### Task 2: Aim math and random numbers

**Files:**
- Create: `src/core/aim.js`, `src/core/rng.js`
- Test: `tests/aim.test.js`, `tests/rng.test.js`

**Interfaces:**
- Produces:
  - `createRng(seed:number) -> () => number` returns values in [0, 1). It is deterministic for a given seed (use mulberry32). `randRange(rng, a, b) -> number`.
  - `applyLook(view:{yaw:number, pitch:number}, dx:number, dy:number, degPerCount:number) -> {yaw, pitch}`, in radians. Moving the mouse right (dx > 0) turns right (yaw decreases, matching Three.js's rotation sense). Moving down (dy > 0) looks down. Pitch is clamped to ±89°.
  - `countsToDegrees(counts:number, degPerCount:number) -> number`.
  - `verticalFov(hFovDeg:number, refAspect = 16/9) -> number` in degrees: `2·atan(tan(h/2)/refAspect)`.
  - `aimDirection(yaw, pitch) -> THREE.Vector3`, a unit vector: `(−sin(yaw)·cos(pitch), sin(pitch), −cos(yaw)·cos(pitch))`. This matches a Three.js camera with `rotation.order = 'YXZ'`, `rotation.y = yaw` and `rotation.x = pitch`.
  - `isOnTarget(origin:THREE.Vector3, dir:THREE.Vector3, target:Target) -> boolean`. For a body it uses a `THREE.Ray` against the `Box3` described in Shared types. For a head it uses a ray against a `Sphere`. Targets behind the camera never count.
  - `angularOffset(origin, dir, point) -> {right:number, up:number}` in degrees, giving where `point` sits relative to the aim. Flick hints use it.

- [ ] **Step 1: Write failing tests**

```js
test('rng deterministic per seed', () => { const a = createRng(7), b = createRng(7); expect(a()).toBe(b()); });
test('rng in [0,1)', () => { const r = createRng(1); for (let i=0;i<1000;i++){ const v=r(); expect(v>=0&&v<1).toBe(true);} });
test('applyLook turns 360° for 360/deg counts', () => {
  const v = applyLook({ yaw: 0, pitch: 0 }, 360 / 0.05, 0, 0.05);
  expect(Math.abs(Math.cos(v.yaw) - 1)).toBeLessThan(1e-9);
});
test('applyLook clamps pitch to ±89°', () => {
  expect(applyLook({ yaw: 0, pitch: 0 }, 0, 1e6, 0.05).pitch).toBeCloseTo(-89 * Math.PI / 180);
});
test('mouse right turns right', () => {
  const v = applyLook({ yaw: 0, pitch: 0 }, 100, 0, 0.05);
  expect(aimDirection(v.yaw, v.pitch).x).toBeGreaterThan(0);
});
test('verticalFov of 90 at 16:9 is ~58.72', () => { expect(verticalFov(90)).toBeCloseTo(58.716, 2); });
test('aimDirection default looks down -Z', () => { /* (0,0,-1) */ });
test('ray hits body box ahead', () => {
  const t = { kind: 'body', position: new THREE.Vector3(0, 0, -12), height: 1.8 };
  expect(isOnTarget(new THREE.Vector3(0, 1.6, 0), aimDirection(0, 0), t)).toBe(true);
});
test('ray misses body to the side', () => { /* position x = 2 → false */ });
test('ray hits head sphere only within radius', () => { /* radius 0.11 at (0,1.6,-10): hit; at (0.2,1.6,-10): miss */ });
test('target behind camera never counts', () => { /* body at z = +12 → false */ });
test('angularOffset right/up signs', () => { /* point to the right and above → right>0, up>0 */ });
```

- [ ] **Step 2: Run `npm test`.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `rng.js` and `aim.js` to the interfaces above.
- [ ] **Step 4: Run `npm test`.** Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -am "Add aim math and seeded random"` (add the new files first).

---

### Task 3: Difficulty table and target motion

**Files:**
- Create: `src/drills/params.js`, `src/drills/motion.js`
- Test: `tests/motion.test.js`

**Interfaces:**
- Consumes: `createRng`, `randRange` (Task 2).
- Produces:
  - `getParams(drillId, difficulty) -> object`. These are the starting values. The builder tunes them by playtesting (spec: "Easy winnable by a newcomer, Hard challenging for a regular"), but the levels must stay ordered: harder means faster, more frequent reversals and smaller targets.

| drill | field | easy | medium | hard |
|---|---|---|---|---|
| strafe | distance (m) | 12 | 12 | 12 |
| strafe | speed (m/s) | 2.5 | 4.0 | 5.5 |
| strafe | reverseInterval [min,max] s | [1.2, 2.0] | [0.6, 1.4] | [0.3, 1.0] |
| strafe | jumpChance (per reversal) | 0 | 0.15 | 0.25 |
| strafe | slideChance (per reversal) | 0.1 | 0.15 | 0.2 |
| all strafe | lane half-width 4 m, slide = 1.8× speed for 0.4 s at height 1.0, jump vy 4.5 m/s with gravity 12 | | | |
| flick | yaw spread ±° / pitch spread ±° | 30 / 12 | 35 / 15 | 35 / 15 |
| flick | outsideViewChance (yaw 45–70°) | 0 | 0 | 0.2 |
| flick | distance range (m) | [10, 15] | [10, 18] | [12, 20] |
| switch | wander speed (m/s) | 0.5 | 1.0 | 1.6 |
| switch | killTime (s on target) | 0.6 | 0.45 | 0.3 |
| switch | distance range (m), yaw spread ±° | [10, 18], 30 | [10, 18], 35 | [10, 18], 40 |
| micro | head radius (m) at 10 m | 0.15 | 0.11 | 0.08 |
| micro | wander speed (m/s), box ±0.6 m | 0.3 | 0.5 | 0.8 |
| micro | direction change interval [min,max] s | [0.6, 1.0] | [0.4, 0.8] | [0.3, 0.6] |

  - All bodies are 1.8 m tall.
  - `createStrafeMotion(p, rng) -> {update(dt):void, position:THREE.Vector3, height:number, time:number, events:Array<{t:number, type:'reverse'|'jump'|'slide'}>}`. The target moves along x within ±4 at z = −distance. When it reaches a lane edge it reverses (logged as `reverse`). Random reversals are drawn from `reverseInterval`. On each reversal it rolls `jumpChance`, then `slideChance` (a jump and a slide never happen at once). `height` is 1.0 during a slide, otherwise 1.8. `position.y` is ≥ 0 and is the feet height during a jump.
  - `createWander(p:{speed, interval:[min,max], center:THREE.Vector3, halfExtent:THREE.Vector3}, rng) -> {update(dt), position}`. It picks a new random direction every `interval`, moves at `speed` and stays inside the box (clamp, then pick a new direction). Switch uses this with halfExtent (3, 0, 1.5), and Micro uses it with (0.6, 0.4, 0).

- [ ] **Step 1: Write failing tests**

```js
test('strafe stays in lane over 60 s at hard', () => { /* step dt=1/60; |x|<=4+1e-6 throughout; y>=0 */ });
test('strafe logs reversals and reverses velocity', () => { /* events with type reverse; x direction flips */ });
test('easy never jumps', () => { /* 300 s easy: no 'jump' events */ });
test('hard reverses more often than easy over 60 s', () => { /* count reverse events with same seed */ });
test('slide lowers height then restores', () => { /* after a 'slide' event height 1.0, 0.5 s later 1.8 */ });
test('deterministic for same seed', () => { /* two motions with seed 3 give the same x after 10 s */ });
test('wander stays inside box', () => { /* 60 s, every frame inside center ± halfExtent */ });
test('params ordered by difficulty', () => {
  expect(getParams('strafe','hard').speed).toBeGreaterThan(getParams('strafe','easy').speed);
  expect(getParams('micro','hard').radius).toBeLessThan(getParams('micro','easy').radius);
  expect(getParams('switch','hard').killTime).toBeLessThan(getParams('switch','easy').killTime);
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement** `params.js` (the table above) and `motion.js`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add difficulty table and target motion"`.

---

### Task 4: The four drills

**Files:**
- Create: `src/drills/strafeTrack.js`, `src/drills/flick.js`, `src/drills/switch.js`, `src/drills/micro.js`, `src/drills/index.js`
- Test: `tests/drills.test.js`

**Interfaces:**
- Consumes: `getParams`, `createStrafeMotion`, `createWander` (Task 3), and `isOnTarget`, `angularOffset`, `aimDirection` (Task 2).
- Produces:
  - `DRILLS = [{id:'strafe', name:'Strafe Track'}, {id:'flick', name:'Flick'}, {id:'switch', name:'Switch'}, {id:'micro', name:'Micro'}]`, `DURATION = 45`.
  - `createDrill(id:DrillId, difficulty:Difficulty, rng) -> Drill`:

```js
Drill {
  id, difficulty,
  elapsed: number, done: boolean,      // done when elapsed >= 45; further update/click do nothing
  targets(): Target[],
  update(dt:number, aim:{origin:THREE.Vector3, dir:THREE.Vector3}): void,  // advances motion, then scores this frame
  click(aim): void,                    // Flick only; no-op elsewhere
  hud(): string,                       // live score text for the bottom of the screen
  result(): DrillResult
}
```

  - Scoring, by drill:
    - **strafe:** `score = round(100 · onTime / elapsed)`, `display = "71%"`. `stats = {onTime, elapsed, offAfterReverse, offAfterJumpSlide, offOther}`. Off-target time counts as "after" an event if it happens within 0.4 s of it.
    - **flick:** one target at a time, placed by the yaw/pitch spread and distance (and, on Hard, sometimes outside the view). A hit adds `round(100 + 200 · max(0, 1 − t/1.5))`, where `t` is seconds since that target appeared, and the next target appears at once. A miss subtracts 25 and the target stays. The score is floored at 0. `display = "812"`. `stats = {hits, misses, accuracy, avgTime, overshoots, undershoots}`. A miss is an **overshoot** when the aim has passed the target along the direction from where the aim was when the target appeared, i.e. the dot product of (aim offset − target offset) and the flick direction is > 0. Otherwise it is an undershoot. Use `angularOffset`.
    - **switch:** three body targets. Each frame, the target under the crosshair accumulates on-time, and it dies at `killTime` and respawns somewhere new. `score = kills`, `display = "54"`. `stats = {kills, switchTime, onTime}`. `switchTime` is time with no target under the crosshair.
    - **micro:** one head target wandering around a centre at (0, 1.6, −10), straight ahead at eye height. `score = round(100 · onTime / elapsed)`. `stats = {onTime, elapsed, crossings}`. A crossing is the aim passing over the target's centre horizontally, i.e. the sign of the `right` offset changes while the aim is within 3 radii.

- [ ] **Step 1: Write failing tests.** Use a fixed seed and a helper `aimAt(target)` that returns the aim from (0, 1.6, 0) towards the target's centre.

```js
test('every drill ends at 45 s', () => { /* for each id: update 46 s with dt 1/60 → done true, elapsed ≈ 45 */ });
test('strafe: perfect aim scores 100', () => { /* aimAt each frame */ });
test('strafe: never on target scores 0', () => { /* aim straight up */ });
test('strafe: off time after a reversal is attributed', () => { /* aim fixed at x=0 lane; offAfterReverse > 0 */ });
test('flick: instant hit scores 300', () => { /* click aimAt immediately → score 300, next target spawned */ });
test('flick: miss costs 25, floored at 0', () => { /* click at sky → score 0 not negative, misses 1 */ });
test('flick: overshoot detected', () => { /* aim beyond target along flick direction → overshoots 1 */ });
test('flick: hard sometimes spawns outside view, easy never', () => { /* 200 spawns, |yaw| > 45° count */ });
test('switch: holding on a target kills it after killTime', () => { /* easy 0.6 s → kills 1, target replaced */ });
test('switch: always three targets', () => { /* targets().length === 3 after kills */ });
test('micro: target is a head', () => { /* targets()[0].kind === 'head' */ });
test('strafe/flick/switch targets are bodies', () => { /* kind === 'body' */ });
test('click is a no-op outside flick', () => { /* strafe.click does not throw or change score */ });
test('update after done changes nothing', () => { /* result() same before/after extra update */ });
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement** the four drill modules and `index.js`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add the four drills with scoring"`.

---

### Task 5: Hints

**Files:**
- Create: `src/drills/hints.js`
- Test: `tests/hints.test.js`

**Interfaces:**
- Consumes: `DrillResult.stats` shapes from Task 4.
- Produces: `hintFor(drillId, stats) -> string`. The first rule that matches wins.

| drill | rule | hint |
|---|---|---|
| strafe | offAfterReverse ≥ 50% of off time | "You lose it mostly right after it changes direction." |
| strafe | offAfterJumpSlide ≥ 40% of off time | "Jumps and slides throw you off. Watch its feet, not just its body." |
| strafe | on% < 40 | "Try a slower speed and focus on staying smooth." |
| strafe | else | "Solid tracking. Try the next difficulty when it feels easy." |
| flick | misses ≥ 3 and overshoots ≥ 60% of misses | "Your flicks overshoot. Try slowing down near the target." |
| flick | misses ≥ 3 and undershoots ≥ 60% of misses | "Your flicks stop short. Commit to the full movement." |
| flick | avgTime > 0.9 | "You're accurate but slow. Try to move as soon as it appears." |
| flick | accuracy < 0.7 | "Lots of misses. Aim for clean hits before speed." |
| flick | else | "Sharp flicking." |
| switch | switchTime > onTime | "Most time goes to moving between targets. Snap to the next one faster." |
| switch | else | "Finishing targets is your slow part. Stay locked until each one drops." |
| micro | crossings / elapsed > 1.5 per second | "You're overcorrecting. Make smaller, calmer adjustments." |
| micro | else | "You're lagging behind it. Move with the target, not after it." |

The wording above is the builder's (the spec leaves hint wording to the builder), and it may be tuned. With zero off time the strafe ratios count as 0, so no division by zero.

- [ ] **Step 1: Write failing tests**, one per row, building `stats` that hit exactly that rule. Also test that zero off time gives the strafe "Solid" hint, and that zero misses never triggers the overshoot/undershoot hints.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement** `hintFor`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add after-drill hints"`.

---

### Task 6: Warm-up sequence

**Files:**
- Create: `src/app/warmup.js`
- Test: `tests/warmup.test.js`

**Interfaces:**
- Produces: `WARMUP_ORDER = ['strafe','flick','switch','micro']`, `BREAK_SECONDS = 3`. `createWarmup() -> {current():DrillId|null, finish(result:DrillResult, best:{best:number, isNewBest:boolean}):void, isFinished():boolean, summary():Array<{drillId, score, display, best, isNewBest}>}`.

- [ ] **Step 1: Write failing tests:** it starts at strafe; after four `finish` calls `current()` is null and `isFinished()` is true; the summary keeps order and values; calling `finish` after it's finished throws.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add warm-up sequence"`.

---

### Task 7: Rendering, input and frame loop

**Files:**
- Create: `src/game/scene.js`, `src/game/input.js`, `src/game/loop.js`
- Test: `tests/loop.test.js`, `tests/input.test.js`

**Interfaces:**
- Consumes: `verticalFov`, `aimDirection` (Task 2), and `Target` shape.
- Produces:
  - `clampDt(ms:number) -> number` returns seconds, clamped to [0, 0.1]. `createLoop(step:(dt:number)=>void) -> {start(), stop()}` (requestAnimationFrame).
  - `requestLock(el) -> Promise<{raw:boolean}>`. It first calls `el.requestPointerLock({unadjustedMovement:true})`. If that returns a promise that resolves, `raw = true`. If it returns `undefined` (Firefox), or the promise rejects, it calls `el.requestPointerLock()` and returns `raw = false`. If the plain request also fails, the promise rejects.
  - `onMouseMove(cb:(dx,dy)=>void) -> unsubscribe` uses `movementX/Y` and only fires while locked. `onLockChange(cb:(locked:boolean)=>void) -> unsubscribe`. `exitLock()`.
  - `createScene(canvas) -> {setFov(hDeg), setView(yaw, pitch), setTargets(targets:Target[]), render(), resize()}`:
    - The room is a floor (40 × 40), a back wall at z = −25 and side walls at x = ±20. The room uses muted greys, the targets one bright colour (e.g. #ff3b5c), with hemisphere and directional lights.
    - Renderer: `antialias: true`, `setPixelRatio(Math.min(devicePixelRatio, 1.5))`, no shadows.
    - Bodies are a single low-poly capsule (radius 0.25, height matching `Target.height`, feet at `position`). The head is a sphere with radius `Target.radius`.
    - Meshes are pooled and reused, never created per frame.
    - The crosshair is a CSS overlay in the screen centre, not a 3D object.
    - `resize()` sets the canvas size, the camera aspect and `camera.fov = verticalFov(hFov)`. It is called on window `resize` and `fullscreenchange`.

- [ ] **Step 1: Write failing tests**

```js
test('clampDt converts and clamps', () => {
  expect(clampDt(16)).toBeCloseTo(0.016); expect(clampDt(5000)).toBe(0.1); expect(clampDt(-3)).toBe(0);
});
test('requestLock raw when promise resolves', async () => {
  const el = { requestPointerLock: vi.fn(() => Promise.resolve()) };
  await expect(requestLock(el)).resolves.toEqual({ raw: true });
});
test('requestLock falls back when unsupported (undefined return)', async () => {
  const el = { requestPointerLock: vi.fn(() => undefined) };
  await expect(requestLock(el)).resolves.toEqual({ raw: false });
  expect(el.requestPointerLock).toHaveBeenCalledTimes(2);
});
test('requestLock falls back when rejected', async () => {
  const el = { requestPointerLock: vi.fn().mockReturnValueOnce(Promise.reject(new Error('NotSupportedError')))
                                          .mockReturnValueOnce(Promise.resolve()) };
  await expect(requestLock(el)).resolves.toEqual({ raw: false });
});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement** `loop.js`, `input.js` and `scene.js`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Browser check.** Temporarily make `src/main.js` show the scene with one static body target, then run `npm run dev`. In the browser pane: the room and target render; resizing the window keeps the target's shape (no stretching); there are no console errors. Revert the temporary `main.js`.
- [ ] **Step 6: Commit** `"Add rendering, pointer lock input and frame loop"`.

---

### Task 8: App state, screens and wiring

**Files:**
- Create: `src/app/state.js`, `src/ui/screens.js`, `src/styles.css`
- Modify: `src/main.js`, `index.html`
- Test: `tests/state.test.js`

**Interfaces:**
- Consumes: everything above.
- Produces: `reduce(state, event) -> state`, a pure function.
  - The screens are `'home' | 'calibration' | 'countdown' | 'drill' | 'paused' | 'results' | 'warmupBreak' | 'warmupSummary'`.
  - `state = {screen, drillId:DrillId|null, warmup:boolean}`.
  - Events: `{type:'startDrill', drillId}`, `{type:'startWarmup'}`, `{type:'countdownDone'}`, `{type:'lockLost'}`, `{type:'resume'}`, `{type:'restart'}`, `{type:'quit'}`, `{type:'drillDone'}`, `{type:'breakDone', nextDrillId:DrillId|null}`, `{type:'openCalibration'}`, `{type:'closeCalibration'}`, `{type:'home'}`.

Transitions:
- `startDrill`: → countdown with that drill, warmup false.
- `startWarmup`: → countdown with 'strafe', warmup true.
- `countdownDone`: → drill.
- `lockLost`: during countdown or drill → paused. On any other screen it is ignored.
- `resume`: paused → countdown (a 3-2-1 before continuing; the drill's own elapsed time is unchanged).
- `restart`: paused → countdown (main.js creates a fresh drill).
- `quit`: paused → home.
- `drillDone`: → results when warmup is false, warmupBreak when it is true.
- `breakDone`: with nextDrillId → countdown for that drill. With null → warmupSummary.
- `openCalibration` / `closeCalibration`: home ↔ calibration.
- `home`: → home from results or warmupSummary.

Screens (`screens.js`): each one is a function `render<Screen>(root, data, handlers)` that replaces `#ui` content. Layout and copy follow the spec's sketches.
- **Home:** Warm-up (most prominent) with "(all 4, ~4 min)"; the four drills with "best N" from `getStats` for the current difficulty; difficulty toggle; ⚙ Sensitivity; Fullscreen button.
- **First visit:** if `calibrationOffered` is false, show the offer "Match your game's sensitivity, about 1 min" with Calibrate / Skip, then set `calibrationOffered = true`.
- **Countdown:** 3-2-1, one second each. The drill is not updated during it.
- **HUD:** drill name · difficulty, time left, `drill.hud()` at the bottom, and the CSS crosshair.
- **Paused:** Resume / Restart / Quit. Resume and Restart call `requestLock` (pointer lock needs a click from the player).
- **Results:** score, best with a "New best!" highlight, `hintFor`, and Retry / Next drill / Home.
- **Warm-up break:** last score, auto-advancing after `BREAK_SECONDS`. **Warm-up summary:** all four scores against their bests.
- **Calibration:** steps 1–2 from the spec as short text, a marker straight ahead in the 3D view, a live "degrees turned" readout (`countsToDegrees` of the summed dx since Reset), a Reset button, − / + buttons for fine (±1%) and coarse (±10%) steps, a number field, and an FOV field (60–130). Saving writes `sensRaw` or `sensNonRaw` according to the current lock's `raw` flag.
- **Raw-input tip:** shown once (tracked by `rawTipShown`) when a lock comes back `raw:false`, with the exact text from Global Constraints. When `activeSensitivity(...).needsRecalibration` is true, the home screen shows a small "Your mouse mode changed. Recalibrate for accurate aim." link.

`main.js` wiring:
- Load settings with `safeStorage()`.
- In the loop's `step(dt)`, only while `screen === 'drill'`: call `drill.update(dt, aim)`, then `scene.setTargets(drill.targets())`, `scene.setView(...)` and `scene.render()`. When the drill is done, call `recordRun` and dispatch `drillDone`.
- Mouse moves call `applyLook` with the active sensitivity during drill and calibration. Left click calls `drill.click(aim)`.
- `onLockChange(false)` dispatches `lockLost`.

- [ ] **Step 1: Write failing tests**

```js
test('lock lost during drill pauses', () => {
  expect(reduce({ screen: 'drill', drillId: 'strafe', warmup: false }, { type: 'lockLost' }).screen).toBe('paused');
});
test('lock lost during countdown pauses', () => { /* countdown → paused */ });
test('lock lost on home is ignored', () => { /* home stays home */ });
test('warm-up drill done goes to break, last break goes to summary', () => { /* drillDone → warmupBreak; breakDone null → warmupSummary */ });
test('normal drill done goes to results', () => { /* warmup false → results */ });
test('resume goes through countdown', () => { /* paused + resume → countdown, drillId kept */ });
test('quit from pause goes home', () => {});
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement** `state.js`, then `screens.js`, `styles.css` and `main.js`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Browser check** with `npm run dev` in the browser pane. Check each of these:
  - First visit shows the calibration offer.
  - Each drill starts after 3-2-1 and ends at 45 s with a score, best and hint.
  - Esc mid-drill pauses with the timer frozen, and Resume continues from the same time.
  - The Warm-up runs all four drills with breaks and ends on the summary.
  - Bests survive a page reload.
  - Calibration readout reaches 360 after the right mouse distance.
  - Fullscreen toggles and the target proportions stay right.
  - There are no console errors.
- [ ] **Step 6: Commit** `"Add screens, app state and wiring"`.

---

### Task 9: Light-weight checks and release build

**Files:**
- Create: `README.md` (how to run, build and host on GitHub Pages)

- [ ] **Step 1:** Run `npm test`. Expected: all PASS.
- [ ] **Step 2:** Run `npm run build`, then measure the size of `dist/`. Expected: under 1 MB total. If it's over, check that Three.js is imported by name (`import { WebGLRenderer, ... } from 'three'`) so unused parts are dropped from the bundle.
- [ ] **Step 3:** Run `npx vite preview` and open it in the browser pane. Check it with the browser's CPU throttling at 4× slowdown: a drill stays near 60 fps (measure average frame time over 5 s with a small `performance.now()` probe in the console). The page should become usable within ~2 s with network throttling set to "Fast 4G".
- [ ] **Step 4:** Check it in Firefox if it's available: the drill runs, the raw-input tip appears once, and there are no console errors. If Firefox isn't available, say so in the hand-off.
- [ ] **Step 5:** Write the README and commit: `"Add README; verify build size and performance"`.

---

## Left open to the builder (from the spec)

Final speeds, sizes and timings (the Task 3 table is the starting point), the exact hint wording and thresholds, and visual details within the plain-room, bright-target direction.
