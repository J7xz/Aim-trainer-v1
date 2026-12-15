# Light Aim Trainer v2: New Look and Stage Ladder (Design)

Date: 2026-12-15 · Status: draft for approval
Builds on: `docs/superpowers/specs/2026-12-15-aim-trainer-design.md` (v1). Everything in v1 still holds unless this document changes it.

## Intent

The v1 trainer works, but the player finds it "too simple looking" and says "levels are not much". v2 fixes both:

1. **Better visuals.** The plain grey room becomes an indoor shooting range with glowing cyan targets. Hits and misses get flashes, sparks, sounds and score pops, and screens transition smoothly. It should feel like a game, not a test page.
2. **A way to level up.** The Easy/Medium/Hard picker is replaced by a ladder of 30 stages. Each stage awards 1–3 stars, stars unlock the next stage, and your total stars set your rank.

It must still be **light**: it opens instantly and runs smoothly on a weak laptop (the test machine has Intel UHD integrated graphics).

It must also stay **original**. It is in the same genre as well-known aim trainers but copies none of their names, art, level layouts or look.

**Success:** the player opens it and it looks and sounds like a game, always has a next stage to beat, and sees their rank climb as their aim improves.

## Goals

- An indoor shooting-range environment with glowing targets and a pink crosshair (the combination the player picked from mockups C and B).
- Target shapes per drill, as the player picked: glowing **player figures** in Strafe Track and Switch, glowing **balls** in Flick and Micro.
- Hit and miss feedback: flash, sparks, sound, "+points" pop, combo or streak counter, a miss shake, and screen transitions.
- A Glow on/off setting, and sound volume with mute.
- A 30-stage ladder with stars, unlocks and ranks, plus a new home screen built around it.
- Free practice and Warm-up kept, using the player's current stage for each drill.

## Non-goals

- Real bloom/post-processing (approach 2, dropped by the player's choice of approach 1).
- Audio files, music, voice-overs.
- New drill types beyond the four (variety comes from stage twists).
- Unlockable cosmetics, accounts, leaderboards, online anything.
- Mobile or touch.

## Anti-goals (it fails if any of these hold, even if it works)

- It stutters on the integrated-graphics laptop with Glow **on** at 1080p. Glow off is a fallback, not the plan.
- The download goes over ~1 MB, or the page takes more than ~2 s to become usable.
- Any effect moves the camera or the aim direction. Aim must stay exactly where the mouse put it (see Effects).
- It looks like a copy of an existing aim trainer.
- A newcomer can't clear Stage 1, or the ladder has a wall where a stage can't be passed without a huge jump in skill.
- An effect hides the target or the crosshair at the moment of aiming (for example sparks covering the next Flick ball).

## Constraints

- **No play-test round (decided by the player).** Tuning and smoothness are checked by automated means only, so the plan leans conservative:
  - **Smoothness target:** the screen's own refresh rate, up to 144 Hz (about 6.9 ms per frame). The player didn't say their refresh rate, so the effects budget assumes the faster one. Halos, sparks and flashes stay small enough that a Hard stage with Glow on draws well inside that on integrated graphics, with automatic Glow-off as the safety net (see Glow and sound settings).
  - **Star goals** are checked with simulated bot runs in tests: a near-perfect bot gets 3★ everywhere, a deliberately sloppy bot (aim lag and jitter, plus misses) still gets 1★ on Stage 1 and on each drill's early stages, and goals never jump more than a set step between consecutive stages of the same drill. Where a guess is needed, 1★ errs on the easy side.

- Same stack: Three.js + Vite, static output, Vitest for the rules modules. Build on the existing code and tests. The pure modules (`src/core`, `src/drills`, `src/app`) stay pure.
- All v1 constraints remain: pointer lock with raw input where available, 45 s drills, no WASD, localStorage only, sensitivity calibration and FOV.
- Desktop Chrome, Edge and Firefox.

## Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **1 · Lightweight glow**: emissive targets + additive halo sprites, pooled particles, sounds generated with the Web Audio API | Looks close to the neon mockup, almost no download cost, stays smooth on integrated graphics | **Chosen** (by the player) |
| 2 · Real bloom via full-screen post-processing | Prettiest, but redraws the screen several extra times per frame, so a weak laptop needs Glow off and then looks plain | Dropped |
| 3 · Bloom when Glow is on, halos when off | Two looks to build and keep in sync, for little visible gain in 45 s drills | Dropped |

## The look

### The range (from mockup C)

- An indoor range: concrete-panel back and side walls (subtle vertical seams), a darker floor with **yellow lane lines** running away from the player, and a row of **warm overhead light strips** along the ceiling.
- The colour palette: walls #3a3e42–#44494e, floor around #4a443c, lane lines #e9c46a, warm lights #fff7d6. The room is lit softly so the cyan targets are the brightest thing in view.
- Built from a handful of boxes and planes with simple materials. No textures larger than a small generated canvas, no shadows, no reflections.

### Targets (from mockup B, shapes per the player's option 2)

- **Colour:** cyan core (#00e5ff → #0077ff), with a soft additive halo when Glow is on.
- **Strafe Track and Switch:** a glowing **player figure** (a body capsule plus a separate head sphere). The head glows brightest. The whole figure counts as on-target (unchanged from v1).
- **Flick and Micro:** a glowing **ball**. Flick balls are body-sized at their distance (similar visual size to the v1 body) and the whole ball counts. Micro's ball is head-sized (v1 Micro radii), so Micro still trains headshot precision.
- The hit tests change to match the shapes: Flick uses a sphere instead of the v1 body box, and Strafe/Switch keep the body box (it already covers the figure).
- Switch's kill progress is shown as the figure filling up with white from the feet, replacing v1's band.

### Crosshair

Pink (#ff2fb3) with a thin dark outline so it stays visible against the cyan targets and the walls.

### Menus and HUD

- Restyled to match the range: dark panels, cyan accents, warm-yellow highlights for stars and ranks, and a bold condensed heading style. Text must meet WCAG AA contrast.
- The HUD keeps its v1 positions (title and time at the top, score at the bottom) and adds the combo or streak counter.

## Effects

None of these move the camera or change the aim. They are drawn on top.

| Event | Effect |
|---|---|
| Hit (Flick click on target) | The ball flashes white (~80 ms), bursts into 12–20 cyan sparks that fade within ~400 ms, a hit sound plays, and a "+points" pop floats up from the hit point and fades (~600 ms) |
| Kill (Switch target finished) | The figure flashes and bursts into sparks, with a deeper "kill" sound |
| Miss (Flick click off target) | A dull miss sound, and the **HUD text** shakes briefly (~120 ms, a few pixels). The crosshair and the 3D view never move: the crosshair sits on its own still layer, because it is the player's picture of where they're aiming |
| On target in tracking drills (Strafe, Micro) | The target glows a little brighter while you're on it, and a quiet repeating tick plays (with an off switch under the volume setting) |
| Combo (Flick) | A counter "COMBO ×N" grows with hits in a row and resets on a miss. The hit-point bonus is unchanged; the combo is shown, not scored (keeps scores comparable) |
| Streak (Strafe, Switch, Micro) | "STREAK 4.2 s" shows how long you've stayed on target this time |
| Countdown | Beeps on 3-2-1, a higher one on "go" |
| Stars after a stage | Stars appear one by one with a chime each |
| Screen changes | Panels fade and slide in (150–250 ms). With the OS "reduce motion" setting, they just fade |

- Sparks must never cover the next Flick ball: they burst outward from the hit point and fade fast, and the next ball spawns elsewhere anyway.
- Sounds are generated with the Web Audio API (short oscillator and noise blips). The audio starts on the first click, as browsers require.

## Glow and sound settings

- **Glow** on/off (default on). Off hides the halo sprites and halves the spark count. The targets stay bright cyan.
- **Automatic fallback:** if, during the first seconds of a drill, frames are regularly taking longer than the screen's refresh interval, Glow turns itself off for the rest of the session and a short note says so ("Glow turned off to keep things smooth. Turn it back on in settings."). The player's own setting isn't overwritten.
- **Volume** slider (default 60%) with mute. Saved in settings.

## The stage ladder

### Shape

- **30 stages.** They cycle through the drills in order: Strafe Track, Flick, Switch, Micro, Strafe Track, … (so stage 1 is Strafe Track, stage 2 Flick, stage 30 Flick). Each drill appears 7 or 8 times.
- **Difficulty rises smoothly** with the stage number. Each drill's settings (speed, reversal timing, jump/slide chance, spawn spread, kill time, ball size, wander speed) go from **gentler than v1 Easy** at that drill's first stage to **harder than v1 Hard** at its last. The v1 Easy/Medium/Hard values are anchor points along the way.
- **Twists** keep repeats fresh. Each drill gets one or two twists that appear from its middle stages on:
  - Strafe Track: two strafing figures, and staying on either counts.
  - Flick: balls shrink the longer they wait.
  - Switch: four targets instead of three, or targets that strafe instead of wander.
  - Micro: the ball also drifts closer and further away, changing its size.
- The exact numbers for each stage are the builder's to tune (see Left to the builder).

### Stars and unlocking

- Each stage has **three score goals**, for 1★, 2★ and 3★. A run's stars are the highest goal it reached. A stage keeps its best stars and best score ever.
- **Unlocking is one chain.** Stage *n* is unlocked when every stage before it has at least 1★. Stage 1 is always unlocked.
- **Fairness rule (avoids walls):** 1★ on a stage should be reachable within a few tries by a player who **only scraped 1★** on the previous stage of the same drill. So 1★ goals rise gently, because one weak drill must not block the whole ladder. 2★ is solid play, and 3★ is demanding. A newcomer must be able to get 1★ on Stage 1. (My call: the builder check pointed out that tuning 1★ against 3★ play would create walls.)
- Stars count wherever the stage is played: from the ladder, Free practice or the Warm-up. Stars earned on a stage that's still locked are kept, and they start counting toward unlocks once the chain reaches that stage.

### Ranks

Total stars (out of 90) set the rank, shown on the home screen with a bar to the next rank:

| Rank | Stars |
|---|---|
| Recruit | 0–9 |
| Cadet | 10–24 |
| Marksman | 25–39 |
| Sharpshooter | 40–59 |
| Elite | 60–79 |
| Legend | 80–90 |

Reaching a new rank gets a short celebration on the results screen.

## Screens

### Home

```
┌──────────────────────────────────────┐
│  SHARPSHOOTER   ★ 41 / 90  ▰▰▰▰▱▱    │
│  ▶ Continue: Stage 15 · Switch       │
│                                      │
│  Stages   1 ★★★  2 ★★☆  3 ★★★ …      │
│           14 ★☆☆  15 ☆☆☆  16 🔒       │
│                                      │
│  ▶ Warm-up   ·   Free practice       │
│  ⚙ Sensitivity · Glow · Fullscreen   │
└──────────────────────────────────────┘
```

- **Continue** plays the lowest unlocked stage that has no stars, or the highest unlocked stage if all have stars.
- The **stage grid** shows all 30 stages. Each tile shows the number, the drill icon or name, and its stars. Locked tiles are dimmed with a lock. Clicking any unlocked tile plays it.
- **Free practice** opens a small picker with the four drills, each at the player's highest unlocked stage for that drill. **If a drill has no unlocked stage yet, it uses that drill's first stage** (Flick: stage 2, Switch: 3, Micro: 4). It is never hidden, so a newcomer can practise all four from day one.
- **Warm-up** runs the four drills in the same way: each at its highest unlocked stage, or its first stage if none is unlocked yet.
- Settings row: Sensitivity (calibration, unchanged), Glow, Volume, Fullscreen.
- The first-visit calibration offer and the raw-input tip from v1 stay.

### In a stage

The HUD shows "STAGE 15 · SWITCH", the time, the score, the combo or streak, and the three star goals as small markers on a bar that fills as the score rises. Pause, Esc and Resume work as in v1.

### After a stage

- The score, then the stars appear one by one (with chimes). Each goal shows ticked or not.
- Personal best, the v1 tip (with "try an easier difficulty" wording updated to "replay an earlier stage"), and for Flick the hits · accuracy · avg time line.
- A "Stage 16 unlocked!" banner and a rank-up celebration when they happen.
- Buttons: **Retry**, **Next stage** (enabled once unlocked), **Home**.

### Warm-up break and summary

As in v1, restyled. The summary adds the stars earned per drill.

## Saved data

- New key `lat.progress`: for each stage, `{ bestScore, stars }`. Missing or corrupt data means "nothing played yet", as v1 handles bad storage.
- The v1 `lat.scores` data is left untouched but no longer shown. v1 settings (sensitivity, FOV, flags) carry over. The old `difficulty` field is ignored.
- New settings fields: `glow` (default true), `volume` (default 0.6), `muted` (default false), `trackTick` (default true).

## Folded-in fixes from the v1 review (deferred minors)

These touch code v2 rewrites anyway, so they're fixed as part of it:
- The calibration screen updates its input-mode label and starting sensitivity after the first Measure lock.
- Back on the calibration screen restores only sensitivity and FOV, so `rawTipShown` isn't undone.
- The Strafe "changes direction" tip compares the off-target rate inside the post-reversal window with the rate outside it, instead of the raw share.
- Flick balls are kept within a sensible height band (no floating far above the floor).
- Invalid numbers typed into calibration reset to the current valid value.
- A refused fullscreen request is caught, so there's no console error.
- Switch and Strafe targets don't spawn on top of each other. The Micro ball doesn't start exactly under the crosshair.

## Decided by the player

- The range room from mockup C, glowing targets and pink crosshair from mockup B.
- Glowing figures in Strafe Track and Switch, glowing balls in Flick and Micro.
- The stage ladder as the way to level up, with stars, unlocks and ranks.
- Approach 1: lightweight glow.
- Free practice and Warm-up kept.

## My calls (the player can change any of these)

- 30 stages, cycling drills in a fixed order, from gentler than Easy to harder than Hard.
- Stage twists as listed.
- Rank names and star thresholds.
- Stars count from any mode (ladder, practice, warm-up).
- The combo is shown, not added to the score.
- Smoothness target is up to 144 Hz with automatic Glow-off, and star goals are checked by bots and err easy, since there is no play-test.
- The miss shake moves only the HUD text, never the crosshair or the 3D view.
- Unlocking is one chain with gentle 1★ goals, so a weak drill can't wall the ladder.
- Free practice and Warm-up use a drill's first stage when none of its stages is unlocked yet, and stars earned there are kept.
- A quiet on-target tick in tracking drills, with its own off switch.
- The menu restyle (dark panels, cyan accents, warm-yellow stars).
- The Easy/Medium/Hard picker is removed. Old per-difficulty scores are kept in storage but not shown.

## Left to the builder

- The numbers for each stage (speeds, timings, sizes, which stage each twist starts at) and the three star goals per stage, tuned against the fairness rule. Simulated "bot" runs in tests may be used to check that goals rise smoothly and that a near-perfect bot gets 3★ everywhere.
- The exact sound design within "short, generated, not annoying".
- Spark, flash and pop timing within the ranges above.
- The visual details of the room and menus within the palette and description, and the font (a system or single small web font, within the size budget).
- Code structure, as long as rules stay in pure, tested modules.
