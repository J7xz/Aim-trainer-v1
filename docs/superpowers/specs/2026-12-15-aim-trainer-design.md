# Light Aim Trainer — Design

Date: 2026-12-15 · Status: draft for approval

## Intent

A small aim trainer that opens in a browser tab with nothing to install and is ready in seconds. It's for everyone: a regular doing a 3–4 minute warm-up before ranked, and a newcomer who keeps missing shots. The first player is a BloodStrike player on PC with a mouse, so the drills are shaped around BloodStrike's fast fights, full of strafing, sliding and jumping. "Light" means three things here, and all three are requirements:

1. **Quick to open.** It's one web page, with no install, account or sign-up.
2. **Few features, each done well.** It has four drills plus a warm-up, and nothing else.
3. **Easy on the computer.** It runs smoothly on a weak laptop with integrated graphics.

**Success:** someone can open the page, set their sensitivity once, and do a useful warm-up in under 5 minutes. Their aim in BloodStrike feels the same as in the trainer.

## Goals

- First-person 3D view. The mouse turns the camera through pointer lock, and the crosshair stays fixed in the centre.
- Four drills (Strafe Track, Flick, Switch, Micro), each with Easy, Medium and Hard levels and lasting about 45 s.
- A **Warm-up** that runs all four drills back to back on the chosen difficulty.
- Sensitivity calibration that works for any game, including BloodStrike, which has no known conversion formula.
- Best scores and recent runs saved in the browser (localStorage).
- A one-line hint after each drill, based on what went wrong.

## Non-goals

- Accounts, online leaderboards, multiplayer, servers.
- A mobile or touch version. The player uses PC and mouse, and touch aiming would be a different product.
- Custom drill editors, map themes, weapon models, recoil or spray patterns.
- Stats dashboards beyond best score and the last few runs.

## Anti-goals (it fails if any of these hold, even if it works)

- The page takes more than ~2 s to become usable on an ordinary connection, or the total download goes over ~1 MB.
- It stutters (drops well below 60 fps) on an integrated-graphics laptop.
- A newcomer can't work out how to start a drill without reading instructions.
- Aim feels different from the player's game after calibration. That would make the practice useless.
- Mouse input is smoothed, accelerated or lagged. Raw input must go straight to the camera.

## Constraints

- Browser only, desktop, mouse. Must work in current Chrome, Edge and Firefox.
- Pointer Lock API for mouse look. Request `unadjustedMovement: true` where supported (Chrome/Edge) so OS mouse acceleration is bypassed. **If raw input isn't granted** (Firefox, some Chrome setups), still run, but show a small one-time notice: "For accurate aim, turn off Enhance pointer precision in Windows mouse settings, or use Chrome/Edge." The calibration is saved together with whether it was done with raw input or not. If the mode later differs from the one used for calibration, the trainer suggests recalibrating. (My call.)
- **The player stands still and only aims.** There's no WASD movement. The targets do the moving. (My call. Player movement would roughly double the scope.)
- A **Fullscreen** button on the home screen. Drills run fine in a tab, but fullscreen matches the game's screen shape best.
- Three.js is the only runtime dependency. No build step is required, but one is allowed if the output stays a static site.
- Hostable as static files (e.g. GitHub Pages) so it can be shared as a link.

## Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **Single page + Three.js** | A small, well-tested 3D library and a total size of a few hundred KB. Fast to build and reliable. | **Chosen** (by the user) |
| Single page, raw WebGL, no library | A slightly smaller download, but more hand-written rendering code to get wrong, for no gain the user would notice. | Dropped |
| Unity/Godot web export | Better looks, but a 10–30 MB download and a slow start break the "light" goal. | Dropped |

## What the player sees

### Home screen

```
┌─────────────────────────────┐
│  ▶ Warm-up  (all 4, ~4 min) │
│                             │
│  Strafe Track   best 71%    │
│  Flick          best 812    │
│  Switch         best 54     │
│  Micro          best 66%    │
│                             │
│  ⚙ Sensitivity · Difficulty │
└─────────────────────────────┘
```

- The Warm-up button is the most prominent thing on the screen.
- Clicking a drill starts it on the current difficulty after a short 3-2-1 countdown. Clicking also takes pointer lock.
- Difficulty (Easy / Medium / Hard) is one global setting shown on the home screen, and defaults to Easy on first visit.
- On first visit, a short prompt offers calibration ("Match your game's sensitivity, about 1 min"). The player can skip it.

### In a drill

```
┌──────────────────────────────────────────┐
│  Strafe Track · Medium        0:42  ▮▮▮▯ │
│                                          │
│                    ●                     │
│                   ╋                      │
│                                          │
│  On target: 71%                          │
└──────────────────────────────────────────┘
```

- A plain 3D room: a floor, back wall and side walls in muted colours, with simple lighting. Targets use one bright, high-contrast colour.
- A fixed centre crosshair.
- The top bar shows the drill, difficulty and time left. The bottom shows the live score.
- Esc exits pointer lock and pauses the drill. The pause menu offers Resume, Restart and Quit.

### After a drill

- The score is shown next to the personal best for that drill and difficulty. A new best is highlighted.
- One plain-language hint, picked by simple rules from what was recorded. Examples: "You lose it mostly right after it changes direction." "Your flicks overshoot. Try slowing down near the target."
- Buttons: Retry, Next drill (in Warm-up this happens automatically after ~3 s), Home.

## The drills

All drills last 45 s. Targets sit at close-to-mid range, sized like a BloodStrike player at that distance.

**What counts as "on target" (decided by the user):** in Strafe Track, Flick and Switch, the whole body counts. In Micro, the target is head-sized and only that counts. Exact speeds, sizes and timings per difficulty are left to the builder to tune (see below), but the levels must feel clearly different: Easy should be winnable by a newcomer, and Hard should challenge a regular.

1. **Strafe Track.** One player-sized target strafes left and right. It reverses direction at random intervals, and sometimes does a short jump or a quick slide (a burst of speed while it drops lower). Harder levels change direction more often and less predictably and move faster.
   - **Input:** keep the crosshair on the target. No click is needed (my call, see below).
   - **Score:** % of drill time the crosshair was on the target.
   - **Records for hints:** when time off-target happened relative to direction changes, jumps and slides.

2. **Flick.** One target appears at a random spot within the view (and, on Hard, sometimes just outside it at the sides). The player snaps to it and left-clicks. A hit makes the next target appear at once. A miss counts but the target stays.
   - **Score:** points per hit, with more for faster hits and a small penalty for misses. Shown with hits, accuracy % and average time-to-hit.
   - **Records for hints:** overshoot vs undershoot (where misses land relative to the target), and reaction time.

3. **Switch.** Three targets at once, spread across the view and moving slowly. A target dies after the crosshair has been on it for a short total time (it fills up, roughly 0.3–0.6 s depending on difficulty). A new one spawns to replace it.
   - **Input:** no click. Hold the crosshair on the target.
   - **Score:** kills in 45 s.
   - **Records for hints:** time spent between kills (switching) vs on a target (finishing).

4. **Micro.** One small target close to the crosshair, making small, slow, irregular movements, for fine corrections and head-height precision.
   - **Input:** no click. Hold the crosshair on the target.
   - **Score:** % of time on target.
   - **Records for hints:** whether off-target time comes from overcorrecting (crossing back and forth) or lagging behind.

### Warm-up

Runs Strafe Track → Flick → Switch → Micro on the current difficulty, with a ~3 s break between drills that shows the last score. It ends with a summary of all four scores against their bests. Each drill's score also counts toward its own best.

## Sensitivity calibration

BloodStrike has no published conversion formula, so calibration is physical and works for any game:

1. **In their game**, the player finds the mouse distance that turns exactly 360°. A common method: line up on a landmark, put the mouse against the edge of something, and swipe until they come back to the landmark.
2. **In the trainer**, the calibration screen shows a marker straight ahead and a live "degrees turned" readout. The player makes the same physical swipe.
3. The player adjusts the sensitivity with − / + buttons (fine and coarse steps) and a number field until the same swipe gives 360°. The trainer stores this as a sensitivity value: degrees of turn per mouse count.
4. A **Field of view** setting sits next to it, defaulting to 90°. The player can enter their game's FOV so targets look the right size. The number is read as a horizontal FOV at a 16:9 screen shape, which is the most common convention in shooters, and converted to Three.js's vertical FOV for the actual window shape. If BloodStrike turns out to use a different convention, only this conversion changes. (My call, since BloodStrike doesn't document its convention.)

Calibration is reachable at any time from ⚙ Sensitivity. Its values are saved in localStorage.

## Saved data

All saved data stays in localStorage on the player's computer:
- Settings: sensitivity, FOV, difficulty, and whether calibration was offered.
- For each drill and difficulty: the best score and the last ~10 runs (score + date).
- No data leaves the browser.

## Decided by the user

- Browser, no install, PC with mouse, first-person 3D.
- Tracking at the centre, with the four drills listed and a Warm-up.
- Three.js.
- For everyone: newcomers and regulars.
- Whole-body targets in Strafe Track, Flick and Switch, and a head-sized target in Micro.

## My calls (the user can change any of these)

- **No click needed in the tracking drills** (Strafe Track, Switch, Micro). This is simpler for newcomers and focuses on the aim itself. A "hold to fire" option is a possible later addition.
- Each drill lasts 45 s, there are three difficulty levels, and Easy is the default.
- Calibration is done by physically matching a 360° turn, not by game-specific conversion. A FOV setting defaults to 90°.
- One global difficulty setting, not one per drill.
- Plain, muted room with one bright target colour, and a simple cross crosshair. No crosshair customisation for now.
- Hints are chosen by simple rules, not anything clever.
- If raw mouse input isn't available, show a one-time tip and save calibration separately for raw and non-raw input.
- The player stands still. There's no WASD movement.
- FOV is read as horizontal at 16:9, and there's a Fullscreen button.

## Left to the builder

- Exact target speeds, sizes, distances, direction-change timing and jump/slide motion per difficulty. Tune these by playtesting against the "Easy winnable, Hard challenging" bar.
- Flick point values and miss penalty.
- Code structure, file layout, and whether to use a build step (as long as the output is static files).
- Visual details within the "plain room, bright target" direction.
- The exact rule thresholds and wording for hints.
