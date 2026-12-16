# Spray Warm-up — Design

## Intent

The player warms up in this trainer before BloodStrike matches (PC, mouse, mostly an SMG). Their first
fights go wrong in one specific way: **they lose the target while spraying**. Tracking is fine without
recoil; once the gun kicks, the crosshair drifts off a strafing enemy.

The current Warm-up (one run each of Strafe Track, Flick, Switch and Micro at the player's practice
stage, ~4 min) doesn't train that. This change replaces it with a ~6-minute routine built around one
skill: **tracking an unpredictable strafing target while holding fire and pulling against SMG recoil**,
ending with a check that tells the player whether they're at their usual level and ready to queue.

### What the player said, in their words

- "Tracking feels off" → specifically "lose it while spraying".
- Weapon: SMG.
- Current targets: "moving range is too small, they're predictable where they'll change directions".
- Looks: keep the simple, non-human targets from the current game ("these ones are creepy").
- Rejected the realistic preview (warehouse, held guns, animated soldier bots): "the simple version was
  better in terms of tracking, sensitivity, background and just the way it is".

## Goals

- A Warm-up that trains spray tracking: hold fire, recoil climbs, pull down and follow the target.
- Targets that move across a **wide** stretch and turn at **random moments and places**, with stops,
  quick double-backs and jumps, getting more erratic round by round.
- SMG feel: fast fire, steady climb, small random sideways wander, 30-round magazine with a reload.
- A recoil strength setting so the player can match the kick to their SMG.
- A ready check that compares today against the player's own past warm-ups.

## Non-goals

- No change to the 30-stage ladder, star goals, ranks, or the four existing drills (including Strafe
  Track's movement — the player was told it stays as it is).
- No realistic assets: no held gun model, no human or animated bots, no new room. The throwaway preview
  (`spike/`, git-ignored) contributes nothing to the build.
- No accounts, network, or online comparison.
- No attempt to reproduce BloodStrike's exact recoil pattern; the setting approximates the feel.

## Anti-goals (fails even if it technically works)

- Targets whose turns can be read from a rhythm or from where they are on the range.
- A score that rewards tapping or not shooting over holding a real spray.
- Anything that changes how the existing game feels: sensitivity, field of view, room, target look,
  existing drills and progress.

## Approaches considered

- **A. New spray drill + its own warm-up routine (chosen).** New drill (fire, magazine, recoil, scoring),
  new movement module, a fixed six-round routine with its own saved history. Most new code, but the
  stages, star goals and existing drills are untouched and every part is testable alone.
- **B. Options on the existing Strafe Track drill.** Less code, but Strafe Track's star goals and goal
  tests are tuned to its current movement and time-on-target score; changing it risks shifting stages the
  player has earned stars on. Rejected.
- **C. Like A but the warm-up adapts difficulty live.** Harder to tune and test, and the ready check stops
  meaning anything because every session runs at a different difficulty. Rejected.

## The design

### Flow

The home screen's **Warm-up** button now runs this routine (the label changes to "Warm-up — spray,
6 rounds, ~6 min"). The four drills stay reachable through Practice and the stages, as now.

| Round | Name          | What changes                                                        |
|-------|---------------|---------------------------------------------------------------------|
| 1     | Settle        | One target, gentle movement, **no recoil**. Settles the hand.       |
| 2     | Spray 1       | One target, wider and less steady movement, recoil at 50%.          |
| 3     | Spray 2       | Wider, faster, more erratic; recoil at 80%.                         |
| 4     | Spray 3       | Full width and erratic movement; recoil at 100%.                    |
| 5     | Spray switch  | Three targets; each goes down after a set number of hits and a new one appears elsewhere; recoil 100%. |
| 6     | Ready check   | Same as round 4. Its score is the ready verdict.                    |

Each round lasts the existing drill length (45 s). Between rounds: the existing short break screen
showing that round's score. The run uses the existing countdown, pause on mouse release, and quit.

At the end, a summary shows each round's score and the verdict:
- **"Ready"** — the ready-check score is at or above your usual level (see Ready check).
- **"Not quite — one more?"** — below it, with a button that runs round 6 again (counts as a new ready check).
- **"Building your baseline (n/3)"** — fewer than 3 past warm-ups saved; no verdict yet.

### Spray in Practice

The player asked for the spray rounds to be playable on their own too.

- The Practice picker gets a **Spray** entry next to the four drills. Choosing it shows the five round
  types to pick from: Settle, Spray 1, Spray 2, Spray 3 (full speed, same as the ready check) and Spray
  switch.
- One round runs with the usual countdown, pause and quit. The results screen shows damage % and
  accuracy, plus your best for that round type, with **Again** and **Home**.
- *(Designer's call)* Practice runs have no stars and no stage progress, and they don't feed the
  warm-up's ready-check baseline. They keep only a best damage % per round type and recoil strength.
- This means the code paths that assume every run belongs to a stage (stage title, results screen,
  recording the run) need a path for runs that don't.

### Firing (new)

- Hold left mouse to fire; release stops. This needs a mouse-up path in input — today only mouse-down
  (`drill.click`) reaches drills.
- Fire rate **14 shots/s**. Magazine **30**. When empty, an automatic reload of **1.6 s** (no firing),
  then a full magazine. The HUD shows rounds left and a reload bar.
- Every shot is an instant hit test along the current aim (with recoil applied) against the targets,
  using the existing target shapes and hit test (`isOnTarget`). No random bullet spread: recoil is the
  whole challenge.
- Feedback per shot: short generated shot sound, and the existing hit flash on the target when it hits.

### Recoil (new)

- Recoil is an **offset added to the player's view** (yaw and pitch), so the crosshair and camera climb
  together and the player must pull the mouse down and across to stay on target — as in the player's game.
- While firing, each shot adds a vertical climb and a random sideways step; the sideways offset wanders
  but stays inside a bound so it never runs away.
- After release, the offset recovers to zero over about 0.3 s.
- **Recoil strength setting** on the home screen's settings: Light / Medium (default) / Heavy, saved with
  the other settings. Each round's recoil percentage multiplies the chosen strength.
- Starting values (tuned in testing): per shot, climb Light 0.10°, Medium 0.16°, Heavy 0.24°; sideways
  step up to ±0.10° with the sideways offset bounded to ±1.2°; the climb stops growing after 2 s of
  continuous fire (it plateaus, like most SMGs).
- *Tuned in testing (2026-12-16):* climb raised to Light 0.22°, Medium 0.32°, Heavy 0.45° per shot. At the
  starting values a player who never pulled down still scored 98% at Medium on body targets, so the warm-up
  would not have trained the pull-down. Spray 3's movement was made more erratic (speed 4.0–6.5 m/s,
  segments 0.2–0.8 s, double-back 0.35, jump 0.2) so a slower player clearly falls off by round 4.

### Target movement (new module; existing `createStrafeMotion` stays as is)

- Figures are the existing glowing body targets (1.8 m), at **10 m**.
- Movement is a series of **segments**. Each segment picks a direction, a speed from a range and a
  duration from a range, all random. Turns therefore happen at random times and random places, not at
  the edges.
- Each new segment may instead be:
  - a **stop**: stand still for 0.2–0.5 s;
  - a **double-back**: a very short segment (0.12–0.25 s) the other way, then continue — the A-D spam;
  - a **jump** (while moving).
- The edge of the range only clamps and starts a new segment; it is wide enough (up to ±9 m, about ±42°)
  that edges are rare turn points.
- Settings per round (starting values; tuned in testing):

| Round | Half width | Speed (m/s) | Segment (s)  | Stop | Double-back | Jump |
|-------|-----------:|------------:|-------------:|-----:|------------:|-----:|
| 1     | 5 m        | 2.0–3.0     | 1.2–2.0      | 0    | 0           | 0    |
| 2     | 6 m        | 2.5–4.0     | 0.7–1.6      | 0.10 | 0.10        | 0    |
| 3     | 7.5 m      | 3.0–5.0     | 0.4–1.2      | 0.15 | 0.20        | 0.10 |
| 4, 6  | 9 m        | 3.5–6.0     | 0.25–1.0     | 0.15 | 0.30        | 0.15 |
| 5     | 9 m        | as round 3  | as round 3   | as 3 | as 3        | as 3 |

Round 5's three targets move independently at staggered depths (10, 12, 14 m); each goes down after
**12 hits** and is replaced at a random spot.

### Score

- **Damage %** = hits ÷ the number of shots a perfect player could have fired in the round (14/s, minus
  reload time a non-stop sprayer would spend). Holding a clean spray scores highest; tapping or not
  firing scores low, because unfired shots count against you.
- Also shown, not used for the verdict: accuracy (hits ÷ shots fired).

### Ready check

- Every finished warm-up saves `{ date, recoilStrength, rounds: [damage% × 6] }` to localStorage under a
  new key, keeping the last 20.
- "Your usual level" = the median ready-check score of your last 10 saved warm-ups **at the same recoil
  strength**. Ready if today ≥ that median − 5 points.
- Fewer than 3 saved warm-ups at this strength → "Building your baseline (n/3)".
- A "one more?" retry of round 6 gets its own verdict on screen, judged on the retry's score alone (the
  question it answers is "am I ready *now*?").
- *(Designer's call)* Only the **first** ready check of each warm-up is saved and used for the baseline.
  Retries are shown but not saved, so the usual level stays a fair single-try number and doesn't creep
  up from best-of-several attempts.
- The warm-up does not record anything to stage progress or stars.

### Kept from the current game

Room, target look and glow, sensitivity and field-of-view calibration, raw-input handling, countdown,
pause and quit, break screen, sound volume and mute, the Glow perf guard, and the dev-only debug hook.

## Constraints

- Same stack: Three.js, Vite, Vitest, ES modules; no new dependencies, no downloaded assets.
- Progress stays in localStorage only; a broken or blocked storage must not break the warm-up (use the
  existing `readJson`/`writeJson`).
- Deterministic with a seeded RNG (the existing `rng.js`) so movement and recoil can be tested.

## Left to the builder

- Exact numbers in the two tables and the recoil values: they are starting points to tune by feel and by
  simulated-player tests (a perfect tracker should score high on round 1 and lower but still high on round
  4; a laggy tracker should clearly fall off from round 1 to round 4).
- HUD layout for ammo and reload, and the summary layout, within the existing screen style.
- How the old `createWarmup` is replaced or generalised.
