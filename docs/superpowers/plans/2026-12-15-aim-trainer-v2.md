# Light Aim Trainer v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the working v1 trainer into a game-like v2. It gets a shooting-range look with glowing targets, hit and miss effects with generated sound, and a 30-stage ladder with stars, unlocks and ranks, and stays light.

**Architecture:** This keeps v1's split. Pure, tested rules modules handle stages, progress, drills, hints, warm-up and app state, plus a new frame-budget guard. A thin browser layer handles the Three.js scene, effects, audio, DOM screens and `main.js` wiring. Drills stop taking a difficulty name and take a stage's parameter object instead. Star goals are checked by simulated bot players in tests.

**Tech Stack:** JavaScript ES modules, Three.js, Vite, Vitest, Web Audio API.

**Spec:** `docs/superpowers/specs/2026-12-15-aim-trainer-v2-design.md`. It builds on v1's spec, `docs/superpowers/specs/2026-12-15-aim-trainer-design.md`. Read both.

## Global Constraints

- Everything in v1 that v2 doesn't change still holds: pointer lock with raw input where available, 45 s drills, no WASD, localStorage only, calibration and FOV, desktop Chrome/Edge/Firefox.
- **No play-test round.** Tuning and smoothness are proven by tests and measurement only. When in doubt, 1★ errs easy.
- Smoothness target: the screen's own refresh rate, **up to 144 Hz (~6.9 ms per frame)**, on integrated graphics with Glow on. If that fails, the automatic Glow-off fallback kicks in.
- Total download stays under ~1 MB, and the page is usable in under ~2 s. There is no bloom or post-processing, and no audio files.
- **No effect moves the camera or the aim direction.** The crosshair sits on its own still layer, and only the HUD text shakes.
- Palette: walls #3a3e42–#44494e, floor ~#4a443c, lane lines #e9c46a, lights #fff7d6, target cyan #00e5ff → #0077ff, crosshair #ff2fb3 with a dark outline. Text meets WCAG AA contrast.
- Target shapes: player **figures** (body capsule + head sphere) in Strafe Track and Switch, where the whole figure counts as a hit. **Balls** in Flick and Micro. Micro's ball is head-sized.
- Ranks by total stars out of 90: Recruit 0–9, Cadet 10–24, Marksman 25–39, Sharpshooter 40–59, Elite 60–79, Legend 80–90.
- Exact copy:
  - Glow note: "Glow turned off to keep things smooth. Turn it back on in settings."
  - Unlock banner: "Stage N unlocked!"
  - Hint wording: "replay an earlier stage" replaces "Try a slower speed / easier difficulty".
- The game must stay original: no names, art or layouts from any existing aim trainer.

## Review Focus

1. **A player who never clears a drill's stage.** Later stages of the other drills still get unlocked only through the chain, and Continue never offers a locked stage. Covered by the Task 1 `continueStage` tests.
2. **Stars earned on a locked stage via Free practice or the Warm-up.** They're saved, but they don't unlock anything until the chain reaches that stage. Covered by the Task 1 `isUnlocked` test.
3. **A slow laptop.** Glow switches off once, mid-session, without overwriting the saved setting, and never flips back and forth. Covered by the Task 6 `createPerfGuard` tests.
4. **Audio is blocked until the first click, or the Web Audio API is missing.** The game plays silently with no errors. Covered by the Task 7 tests with a missing `AudioContext`.
5. **v1 saved data from before the upgrade** (`difficulty` field, `lat.scores`). v2 loads with v1's sensitivity, FOV and flags kept, and every stage starts unplayed. Covered by the Task 1 migration test.

---

## File Structure

```
src/core/settings.js       MODIFY  new fields glow, volume, muted, trackTick; drop difficulty
src/core/progress.js       CREATE  per-stage best/stars, unlock chain, rank, continue stage
src/core/aim.js            MODIFY  'ball' target kind (sphere)
src/stages/stages.js       CREATE  30-stage table: drill, params, twists, star goals
src/drills/params.js       MODIFY  anchors: gentle, easy, medium, hard, extreme per drill
src/drills/*.js            MODIFY  drills take params; twists; feedback events, combo/streak
src/drills/hints.js        MODIFY  strafe rate comparison, new wording
src/app/state.js           MODIFY  stage-based states
src/app/warmup.js          MODIFY  warm-up over 4 stage numbers
src/game/perf.js           CREATE  refresh estimate + frame-budget guard (pure)
src/game/audio.js          CREATE  generated sounds
src/game/scene.js          MODIFY  range room, figures, balls, halos, sparks, flashes
src/game/fx.js             CREATE  pooled sparks + halo sprite texture
src/ui/screens.js          MODIFY  home (rank, continue, grid, practice), HUD, results with stars, settings
src/ui/popups.js           CREATE  "+points" pops projected from 3D
src/styles.css             MODIFY  range palette, transitions, reduced motion
src/main.js                MODIFY  wiring
tests/bots.js              CREATE  perfect + sloppy simulated players
```

Shared shapes:

```js
/** @typedef {{kind:'body', position:Vector3, height:number} | {kind:'ball', position:Vector3, radius:number}} Target
 *  body: feet centre, box 0.5 × height × 0.5 for hits; drawn as a figure (capsule + head sphere radius 0.13 at top).
 *  ball: sphere centre. ('head' from v1 is renamed 'ball'.) */
/** @typedef {{type:'hit'|'miss'|'kill', point:Vector3|null, points:number}} FeedbackEvent */
/** @typedef {{n:number, drillId:DrillId, t:number, params:object, goals:[number,number,number]}} Stage */
```

---

### Task 1: Settings v2 and progress storage

**Files:**
- Modify: `src/core/settings.js`
- Create: `src/core/progress.js`
- Test: `tests/settings.test.js` (modify), `tests/progress.test.js`

**Interfaces:**
- Produces:
  - `loadSettings(storage)` returns v1 fields minus `difficulty`, plus `glow:boolean` (default true), `volume:number` in [0, 1] (default 0.6), `muted:boolean` (false) and `trackTick:boolean` (true).
  - `STAGE_COUNT = 30` (exported from `progress.js`).
  - `loadProgress(storage) -> Array<{bestScore:number|null, stars:0|1|2|3}>` with length 30, under key `lat.progress`.
  - `starsFor(score, goals) -> 0..3`.
  - `recordStageRun(storage, n, score, goals) -> {stars, bestScore, isNewBest, starsBefore, newlyUnlocked:number|null, rankBefore, rankAfter}`. `rankBefore` and `rankAfter` are rank objects. Stars and best only ever go up.
  - `isUnlocked(progress, n) -> boolean`: n === 1, or every stage 1..n−1 has stars ≥ 1.
  - `totalStars(progress)`.
  - `RANKS = [{name:'Recruit',min:0},{name:'Cadet',min:10},{name:'Marksman',min:25},{name:'Sharpshooter',min:40},{name:'Elite',min:60},{name:'Legend',min:80}]`.
  - `rankFor(total) -> {name, min, nextMin:number|null}`.
  - `continueStage(progress) -> n`: the lowest unlocked stage with 0 stars, otherwise the highest unlocked stage.

- [ ] **Step 1: Write failing tests.**

```js
test('v1 settings migrate: sensitivity/FOV/flags kept, difficulty dropped, new defaults', () => {
  const s = fakeStorage({ 'lat.settings': JSON.stringify({ sensRaw: 0.04, fovH: 103, difficulty: 'hard', calibrationOffered: true }) });
  const r = loadSettings(s);
  expect(r).toMatchObject({ sensRaw: 0.04, fovH: 103, calibrationOffered: true, glow: true, volume: 0.6, muted: false, trackTick: true });
  expect('difficulty' in r).toBe(false);
});
test('volume out of range falls back to 0.6', () => { /* volume: 3 → 0.6 */ });
test('fresh progress: 30 unplayed stages, only stage 1 unlocked', () => { /* every stars 0, isUnlocked 1 true, 2 false */ });
test('starsFor thresholds', () => { expect([starsFor(9,[10,20,30]), starsFor(10,[10,20,30]), starsFor(30,[10,20,30])]).toEqual([0,1,3]); });
test('1 star unlocks the next stage and reports it', () => {
  expect(recordStageRun(s, 1, 50, [40,60,80]).newlyUnlocked).toBe(2);
});
test('stars and best never go down', () => { /* 80 → 3★, then 10 → still 3★ best 80, isNewBest false */ });
test('stars on a locked stage are kept but unlock nothing until the chain reaches it', () => {
  recordStageRun(s, 3, 999, [1,2,3]);
  const p = loadProgress(s);
  expect(p[2].stars).toBe(3); expect(isUnlocked(p, 3)).toBe(false); expect(isUnlocked(p, 4)).toBe(false);
  recordStageRun(s, 1, 999, [1,2,3]); recordStageRun(s, 2, 999, [1,2,3]);
  expect(isUnlocked(loadProgress(s), 4)).toBe(true);
});
test('rankFor boundaries', () => {
  expect(rankFor(9).name).toBe('Recruit'); expect(rankFor(10).name).toBe('Cadet');
  expect(rankFor(80)).toEqual({ name: 'Legend', min: 80, nextMin: null }); expect(rankFor(41).nextMin).toBe(60);
});
test('continueStage: first unplayed unlocked, else highest unlocked', () => { /* fresh → 1; 1..5 have ★ → 6; all 30 ★ → 30 */ });
test('corrupt progress JSON reads as fresh', () => {});
```

- [ ] **Step 2: Run `npx vitest run`.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `settings.js` changes and `progress.js` to the interfaces above. Leave `lat.scores` alone (it is no longer read).
- [ ] **Step 4: Run `npx vitest run`.** Expected: all PASS. `scores.js` and its tests stay, unused by the app.
- [ ] **Step 5: Commit** `"Add v2 settings and stage progress"`.

---

### Task 2: Stage table and drills driven by stage parameters

**Files:**
- Modify: `src/drills/params.js`, `src/drills/strafeTrack.js`, `src/drills/flick.js`, `src/drills/switch.js`, `src/drills/micro.js`, `src/drills/motion.js`, `src/drills/index.js`, `src/core/aim.js`
- Create: `src/stages/stages.js`
- Test: `tests/stages.test.js`, `tests/drills.test.js` (update), `tests/aim.test.js` (update)

**Interfaces:**
- Consumes: `progress` shape and `isUnlocked` (Task 1).
- Produces:
  - `getParams(drillId, anchor)`, where anchor is `'gentle'|'easy'|'medium'|'hard'|'extreme'`. The v1 easy/medium/hard values are unchanged. New anchors:

| drill | field | gentle | extreme |
|---|---|---|---|
| strafe | speed, reverseInterval, jumpChance, slideChance | 1.8, [1.6, 2.4], 0, 0 | 6.5, [0.25, 0.8], 0.3, 0.25 |
| flick | yawSpread, pitchSpread, outsideViewChance, distance, **radius** | 20, 8, 0, [8, 12], 0.45 | 40, 15, 0.3, [14, 22], 0.25 |
| flick | radius at easy / medium / hard | 0.40 / 0.35 / 0.30 | |
| switch | speed, killTime, yawSpread | 0.3, 0.75, 25 | 2.0, 0.25, 45 |
| micro | radius, speed, interval | 0.20, 0.2, [0.8, 1.2] | 0.07, 1.0, [0.25, 0.5] |

  - `DRILL_ORDER = ['strafe','flick','switch','micro']`.
  - `getStage(n) -> Stage`. `drillId = DRILL_ORDER[(n−1) % 4]`. `t = k/(K−1)`, where k is the stage's index among that drill's stages and K is how many stages that drill has (strafe 8, flick 8, switch 7, micro 7).
    - Params interpolate piecewise-linearly over the anchors at `t = 0 gentle, 0.25 easy, 0.6 medium, 0.85 hard, 1 extreme`. Numbers and each element of a range interpolate, and booleans and counts come from the twist rules.
    - Twists: strafe `figures = t ≥ 0.55 ? 2 : 1`; flick `shrink = t ≥ 0.4` (the radius shrinks linearly to 50% over 1.5 s while the ball waits); switch `count = t ≥ 0.4 ? 4 : 3` and `strafing = t ≥ 0.75` (targets use strafe motion at 0.6 × speed instead of wander); micro `depthDrift = t ≥ 0.5` (the centre z drifts within −8…−12 m).
  - `goals` for t (starting values; the bot tests decide the final ones). Linear from t = 0 to t = 1:
    - strafe and micro (%): g1 25→40, g2 50→65, g3 75→85.
    - flick: g1 3000→6000, g2 6000→10000, g3 9000→14000.
    - switch (kills): g1 12→20, g2 20→30, g3 28→40.
    - Goals are rounded: % to integers, flick to the nearest 100.
  - `stagesOfDrill(drillId) -> number[]`.
  - `practiceStage(drillId, progress) -> n`: the drill's highest unlocked stage, or its first stage if none is unlocked.
  - `createDrill(id, params, rng)`: the drills take the params object, not a difficulty.
  - Target kind `'ball'` in `isOnTarget` (sphere). `'head'` is removed.
  - Drill additions:
    - `drill.drainEvents() -> FeedbackEvent[]`. Flick pushes hit/miss; a hit's `points` is what it scored and `point` is the ball centre. Switch pushes `kill`.
    - `drill.combo` (Flick: hits in a row, 0 after a miss).
    - `drill.streak` (seconds continuously on target, for Strafe, Switch and Micro).
    - `drill.onTarget` (boolean, for this frame).
  - Folded-in fixes:
    - Flick ball centres stay with y in [0.8, 2.6].
    - Switch and two-figure Strafe targets spawn at least 1.5 m apart.
    - The Micro ball starts at least 3 radii from the crosshair.
    - The strafe stats add `windowTime`, the total time inside post-reversal windows, which Task 3 needs.

- [ ] **Step 1: Write failing tests** in `tests/stages.test.js`:

```js
test('30 stages cycle drills from strafe', () => {
  expect([1,2,3,4,5,30].map((n) => getStage(n).drillId)).toEqual(['strafe','flick','switch','micro','strafe','flick']);
});
test('stage counts per drill', () => { expect(stagesOfDrill('strafe')).toHaveLength(8); expect(stagesOfDrill('micro')).toHaveLength(7); });
test('first stage of a drill is gentler than v1 easy, last harder than v1 hard', () => {
  expect(getStage(1).params.speed).toBeLessThan(getParams('strafe','easy').speed);
  expect(getStage(29).params.speed).toBeGreaterThan(getParams('strafe','hard').speed);
  expect(getStage(28).params.radius).toBeLessThan(getParams('micro','hard').radius);
});
test('difficulty and goals never decrease within a drill', () => { /* for each drill, consecutive stages: speed/killTime direction, every goal ≥ previous */ });
test('goals rise by at most 25% between consecutive stages of a drill', () => {});
test('goals are ordered g1 < g2 < g3', () => {});
test('twists appear from their t', () => { /* strafe figures 1 then 2; switch count 3 then 4; flick shrink false then true */ });
test('practiceStage falls back to the drill first stage', () => {
  const fresh = Array.from({ length: 30 }, () => ({ bestScore: null, stars: 0 }));
  expect(['strafe','flick','switch','micro'].map((d) => practiceStage(d, fresh))).toEqual([1, 2, 3, 4]);
});
```

  In `tests/drills.test.js`, port the v1 tests to `createDrill(id, getStage(n).params, rng)`, then add:
  - flick targets are `kind:'ball'` with y in [0.8, 2.6] over 200 spawns;
  - flick shrink: the radius after 1.5 s of waiting is 50%;
  - flick `drainEvents` reports a hit with points 300 for an instant hit, then a miss;
  - flick `combo` goes 1, 2, then 0 after a miss;
  - a strafe stage with 2 figures counts as on target when aiming at either;
  - switch with count 4 keeps 4 targets, all at least 1.5 m apart after respawns;
  - the micro ball starts at least 3 radii from the crosshair;
  - `streak` resets on leaving the target;
  - strafe `windowTime` ≥ `offAfterReverse`.

- [ ] **Step 2: Run `npx vitest run`.** Expected: the new and ported tests FAIL.
- [ ] **Step 3: Implement** `params.js` anchors, `stages.js`, the drill changes and the `aim.js` `'ball'` kind.
- [ ] **Step 4: Run `npx vitest run`.** Expected: all PASS except the old Easy/Medium/Hard-only drill tests, which you rewrite or remove here. No other suite may stay red.
- [ ] **Step 5: Commit** `"Add 30-stage table; drills take stage params, twists and feedback"`.

---

### Task 3: Bot-checked star goals and hint updates

**Files:**
- Create: `tests/bots.js`, `tests/goals.test.js`
- Modify: `src/stages/stages.js` (goal tuning only), `src/drills/hints.js`, `tests/hints.test.js`

**Interfaces:**
- Consumes: `getStage`, `createDrill`, `drainEvents`, `EYE`.
- Produces: `runBot(stageN, kind:'perfect'|'sloppy', seed) -> DrillResult` (test helper).
  - **perfect:** aims at the target's centre every frame (60 Hz). For several targets it picks the nearest by angle. In Flick it clicks 0.2 s after each spawn.
  - **sloppy:** aims at where the target was 150 ms ago, plus a jitter of up to 0.25° (seeded), and takes 0.35 s to settle on a newly picked Switch target. In Flick it clicks 0.55 s after each spawn, and 20% of clicks are offset by 1.5 radii (misses).

- [ ] **Step 1: Write failing tests** in `tests/goals.test.js`:
  - `perfect bot gets 3★ on every stage` (all 30, seed 1).
  - `sloppy bot gets ≥1★ on stage 1 and on the first two stages of every drill` (stages 1–8).
  - `sloppy bot gets ≤2★ on each drill's last stage` (so 3★ is demanding).

  In `tests/hints.test.js`:
  - The strafe reversal hint fires when the off-target rate inside the window is ≥ 1.5× the rate outside it (build stats with `windowTime`). It does **not** fire when off time is spread evenly on a Hard-like stage (windowTime 27 of 45, offAfterReverse 12 of 20 off).
  - The low-score strafe hint reads "Try replaying an earlier stage and focus on staying smooth."

- [ ] **Step 2: Run `npx vitest run`.** Expected: FAIL (the hint tests are certain to fail; the bot tests may already pass, so record which).
- [ ] **Step 3: Implement** the hint changes. Tune only the goal endpoints in `stages.js` until the bot tests pass, keeping the Task 2 monotonic and 25%-step tests green. If tuning forces a goal below its starting value, prefer lowering g1 (spec: err easy).
- [ ] **Step 4: Run `npx vitest run`.** Expected: all PASS.
- [ ] **Step 5: Commit** `"Check star goals with simulated players; update hints"`.

---

### Task 4: App state and warm-up for stages

**Files:**
- Modify: `src/app/state.js`, `src/app/warmup.js`, `tests/state.test.js`, `tests/warmup.test.js`

**Interfaces:**
- Produces:
  - `INITIAL = {screen:'home', stage:null, warmup:false}`.
  - Events: `startStage{stage}` replaces `startDrill`, `startWarmup{stage}` carries the first stage, and `breakDone{nextStage:number|null}`. All other v1 events are unchanged, and the transitions are the same as v1 with `stage` in place of `drillId`.
  - `createWarmup(stages:number[4])`: `current() -> stage n | null`. Its `summary()` rows are `{stage, drillId, score, display, stars, bestScore}`. `finish(result, record)` takes the `recordStageRun` result.

- [ ] **Step 1: Write failing tests.** Port every v1 state test to `stage`. Add:
  - `startStage from results` → countdown with the new stage;
  - `breakDone nextStage 7` → countdown, stage 7, warmup true;
  - the warm-up summary carries stars and drillId (warm-up over `[1, 2, 3, 4]`).
- [ ] **Step 2: Run `npx vitest run`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Move app state and warm-up to stages"`.

---

### Task 5: Shooting range, figures, balls and glow

**Files:**
- Modify: `src/game/scene.js`
- Create: `src/game/fx.js`

**Interfaces:**
- Consumes: `Target` shapes (Task 2).
- Produces:
  - `createScene(canvas)` keeps v1's methods, and `setTargets(targets, fills = [], onTargetIndex = -1)` now draws figures and balls, brightening the one on target.
  - New: `setGlow(on:boolean)`; `burst(point:Vector3, count:number)` (sparks); `flash(index:number)` (the target turns white for 80 ms); `update(dt)` (advances fx).
  - `projectToScreen(point) -> {x, y, visible}` in CSS pixels, for popups.
  - `fx.js`: `createSparkPool(scene, max = 160)` with `emit(point, n)` and `update(dt)`, using one `Points` object with additive blending and per-particle velocity/age in typed arrays, fading in ~400 ms. `makeHaloTexture() -> CanvasTexture`, a 64 px radial gradient.

Build notes (decisions, not code):
- **Room:** back wall at z = −25 and side walls at x = ±20 with vertical seams (thin darker boxes every ~2.4 m). The floor uses the palette colour. Lane lines are 3–4 thin yellow boxes on the floor running along −z. There are 3 light strips (emissive boxes) near the ceiling at y ≈ 6, plus hemisphere and directional light. No shadows.
- **Figure:** the body capsule (radius 0.25) is scaled to `height − 0.26`, with a head sphere (radius 0.13) on top. Material is `MeshStandardMaterial` with emissive cyan; the head has a higher emissive intensity. When Glow is on, a halo sprite (additive, the halo texture) sits behind the figure at 1.6× its size.
- **Ball:** a sphere with the same material, plus a halo sprite at 2.2× its radius when Glow is on.
- **Switch fill:** the figure's emissive colour lerps to white from the feet up via a material clone per pooled mesh. A simpler stand-in is acceptable: whiten the emissive by `fill` amount.
- **Glow off:** halos hidden, and `burst` emits half as many sparks.
- Meshes, sprites and particles are pooled. Nothing is allocated per frame.

- [ ] **Step 1: Browser check (no unit test; this is rendering).** Temporarily make `src/main.js` show the room with stage 13 Strafe (2 figures), a Flick ball and a Micro ball. Call `burst` every 0.5 s and toggle `setGlow` every 2 s. In the browser pane:
  - compare against `.superpowers/brainstorm/1743-1797340824/content/visual-style.html` option C (room) and `target-shape.html` option 2 (targets);
  - halos appear and disappear with Glow;
  - sparks fade;
  - there are no console errors.
  - Take a screenshot.
- [ ] **Step 2: Measure render cost.** Time 300 renders at 1920 × 1080 with Glow on, a Hard Switch stage (4 figures) and 160 live sparks, then `gl.finish()`. Expected: average ≤ 3 ms on the Intel UHD (well inside 6.9 ms). Record the number in the ledger.
- [ ] **Step 3:** Revert the temporary `main.js`. Run `npx vitest run`. Expected: all PASS.
- [ ] **Step 4: Commit** `"Shooting range room, glowing figures and balls, sparks and halos"`.

---

### Task 6: Frame-budget guard

**Files:**
- Create: `src/game/perf.js`
- Test: `tests/perf.test.js`

**Interfaces:**
- Produces:
  - `estimateRefreshMs(intervalsMs:number[]) -> number`: the median, clamped to [6.9, 16.7]. Returns 16.7 for an empty list.
  - `createPerfGuard({ windowFrames = 120, slowShare = 0.5, budgetShare = 0.75 } = {})` with `record(workMs, refreshMs) -> boolean`. It returns true **once**: on the first time that, within the last `windowFrames` frames (a full window is required), more than `slowShare` of frames had `workMs > budgetShare × refreshMs`. After tripping it always returns false.

- [ ] **Step 1: Write failing tests:**
  - median and clamp (`[16.6, 16.7, 16.8]` → 16.7; `[4, 4, 4]` → 6.9);
  - no trip before a full window;
  - a trip with 70% slow frames;
  - no trip with 30% slow frames;
  - it trips only once and then returns false forever.
- [ ] **Step 2: Run `npx vitest run`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add frame-budget guard for automatic Glow off"`.

---

### Task 7: Generated sound

**Files:**
- Create: `src/game/audio.js`
- Test: `tests/audio.test.js`

**Interfaces:**
- Produces: `createAudio(AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext)` returning `{ resume(), play(name), setVolume(v), setMuted(b) }`.
  - Names: `'hit'|'kill'|'miss'|'tick'|'beep'|'go'|'star'|'rankup'`.
  - If `AudioCtor` is missing, or construction throws, every method is a no-op.
  - Sounds are short oscillator and noise envelopes through one master `GainNode`, all under 300 ms except `rankup` (~700 ms):
    - hit: a bright 880→1320 Hz blip;
    - kill: a lower 330→660 Hz pop with a noise tail;
    - miss: a dull 140 Hz thud;
    - tick: a very quiet 2 kHz click;
    - beep: 600 Hz;
    - go: 900 Hz;
    - star: a rising arpeggio;
    - rankup: a longer arpeggio.

- [ ] **Step 1: Write failing tests:**
  - a missing ctor → all methods callable, nothing thrown;
  - a ctor that throws → the same;
  - with a fake ctor (recording `createOscillator`/`createGain` calls), `play('hit')` creates an oscillator, `setMuted(true)` sets master gain 0, and `setVolume(0.3)` sets master gain 0.3 when not muted;
  - an unknown name is a no-op.
- [ ] **Step 2: Run `npx vitest run`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 5: Commit** `"Add generated sound effects"`.

---

### Task 8: Screens, effects wiring and folded-in fixes

**Files:**
- Modify: `src/ui/screens.js`, `src/styles.css`, `src/main.js`, `index.html`
- Create: `src/ui/popups.js`

**Interfaces:**
- Consumes: everything above.
- Produces (DOM only, verified in the browser):
  - `renderHome(root, {rank, total, nextMin, continueStage, stages:[{n, drillId, stars, unlocked}], showOffer, needsRecal, glow, volume, muted}, on)`, with handlers `continue, stage(n), warmup, practice, calibrate, glow(b), volume(v), mute(b), tick(b), fullscreen, skipOffer`. The settings row has Glow, a volume slider with mute, and an "On-target tick" toggle.
  - `renderPracticePicker(root, [{drillId, name, stage}], on)`.
  - `renderHud(root, {title, goals})` returns `{update(timeLeft, fraction, scoreText, score, comboOrStreakText), setCountdown(n), shake()}`. The star markers sit on the bar at `goal / g3`, scaled so g3 sits at 90% of the bar.
  - `renderResults(root, {title, display, detail, stars, goals, bestDisplay, isNewBest, hint, unlocked:number|null, rankUp:string|null, hasNext}, on)`. The stars animate in one by one (300 ms apart) and call `on.star(i)` so main plays the chime.
  - `renderBreak` and `renderSummary`, restyled with stars.
  - `popups.js`: `createPopups(layer)` with `show(text, x, y)`. Elements are pooled; each floats up 30 px and fades over 600 ms.

Decisions:
- **Layers.** `#crosshair` moves out of `#ui` and into its own fixed layer above everything; it never receives the shake class. The HUD shake is a 120 ms CSS keyframe of ±3 px on the HUD container only.
- **Styles.** Dark panels (#16181c at 92%), cyan accent #00e5ff for primary actions and focus rings, warm yellow #e9c46a for stars and rank. Use a bold condensed system stack for headings (`"Bahnschrift", "DIN Alternate", "Arial Narrow", system-ui`); nothing is downloaded.
- **Transitions.** Panels fade and slide up 8 px over 200 ms. Under `@media (prefers-reduced-motion: reduce)` they only fade and there's no shake.
- **Stage grid.** 6 columns × 5 rows of tiles showing the number, the drill's short name and ★★☆. Locked tiles are dimmed with 🔒 and not clickable.
- **`main.js` wiring:**
  - `audio.resume()` on the first click.
  - Each frame, after `drill.update`: drain events. A hit calls `scene.flash`, `scene.burst(point, 16)`, `audio.play('hit')`, and a popup at `projectToScreen(point)` reading `+points`. A miss calls `audio.play('miss')` and `hud.shake()`. A kill calls `flash`, `burst(…, 20)` and `audio.play('kill')`.
  - The tracking tick: while `drill.onTarget` and `trackTick` is on, `audio.play('tick')` every 120 ms.
  - Countdown beeps: 3-2-1 play `beep`, and "go" plays `go`.
  - Stars: `on.star` plays `star`. A rank-up plays `rankup`.
  - **Glow fallback:** during the countdown, collect rAF intervals and call `estimateRefreshMs`. During a drill, measure each frame's work time (`performance.now()` around update + render) and call `guard.record`. When it trips, call `scene.setGlow(false)` and show a toast with the exact Glow note copy. The saved setting is **not** changed.
  - Finishing a stage calls `recordStageRun` with that stage's goals.
- **Folded-in fixes:**
  - After the Measure lock succeeds, calibration sets `cal.sens = sens()`, updates the input and refreshes the mode label.
  - Back restores only `sensRaw`, `sensNonRaw` and `fovH`.
  - An invalid sensitivity or FOV entry resets the field to the current value.
  - `requestFullscreen()?.catch(() => {})`.

- [ ] **Step 1: Write a failing test** for the one pure helper this task adds: `starMarkerPositions(goals) -> number[]` in `screens.js`, which returns `[g1/g3, g2/g3, 1].map((f) => f * 0.9)`. Test `starMarkerPositions([25, 50, 100])` → `[0.225, 0.45, 0.9]`.
- [ ] **Step 2: Run `npx vitest run`.** Expected: FAIL.
- [ ] **Step 3: Implement** the screens, styles, popups and `main.js` wiring.
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 5: Browser check** with `npm run dev`. Use the page-only test stubs from v1 (pointer lock stub, timer-driven rAF; see the v1 ledger notes) because the pane refuses real pointer lock and throttles frames. Check each of these, plus no console errors:
  - On a fresh visit, home shows Recruit, 0/90, Continue: Stage 1, the grid with only stage 1 unlocked, and the calibration offer.
  - Stage 1 plays with figure targets. The HUD shows star markers and a streak. Finishing it with a stubbed high score animates the stars, shows "Stage 2 unlocked!", and Next stage is enabled.
  - Flick shows hit sparks, "+points" pops and a combo counter. A miss shakes the HUD text while the crosshair stays still (compare its `getBoundingClientRect()` before and during the shake).
  - Free practice lists all four drills, with Flick on stage 2 on a fresh profile.
  - The Warm-up runs four stages and its summary shows stars.
  - The Glow toggle and volume persist after a reload.
  - Forcing the guard to trip (call `record` with large work times in a test hook, or temporarily lower the budget) shows the toast and turns halos off, while the saved `glow` stays true.
  - Calibration shows the correct mode label after Measure on a non-raw stub, and Back keeps `rawTipShown`.
- [ ] **Step 6: Commit** `"New home, stage results with stars, effects, sound and restyle"`.

---

### Task 9: Final checks

- [ ] **Step 1:** Run `npx vitest run`. Expected: all PASS.
- [ ] **Step 2:** Run `npm run build` and measure `dist/`. Expected: under 1 MB total, JS under ~200 kB gzipped.
- [ ] **Step 3:** In the pane, with `vite preview`, repeat the Task 5 render-cost measurement through the real app path: drive 300 frames of a Hard Switch stage with Glow on at 1920 × 1080, timing each frame's update + render work. Expected: the 95th-percentile work time is ≤ 5 ms (inside 144 Hz with margin). Record it.
- [ ] **Step 4:** Update the `README.md` sections on stages, ranks, Glow and volume. Commit `"Update README for v2"`.

---

## Left open to the builder (from the spec)

Final per-stage numbers and goals (within the tests' rules), exact sound design, effect timings within the stated ranges, and the room's visual details within the palette.
