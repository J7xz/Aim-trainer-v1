# Light Aim Trainer

A small first-person aim trainer that runs in a browser tab. You shoot glowing targets in an indoor range across a 30-stage ladder built from four 45-second drills (Strafe Track, Flick, Switch, Micro). It also has a one-click spray Warm-up and sensitivity matching by a 360° swipe, so it works with any game. Progress stays in your browser.

## Run it

```
npm install
npm run dev
```

Open the address it prints (http://localhost:5173). Click **Continue** or a stage: the page captures your mouse. Press Esc to pause.

## Stages, stars and ranks

- 30 stages cycle through Strafe Track, Flick, Switch and Micro, and each one gets harder than the last of its drill. Later stages add twists: two strafing figures, shrinking Flick balls, four Switch targets that later strafe, and a Micro ball that drifts in depth.
- Each stage has three score goals, worth 1, 2 and 3 ★. Earning 1 ★ unlocks the next stage. Stars and bests never go down.
- Your rank comes from your total stars out of 90: Recruit (0), Cadet (10), Marksman (25), Sharpshooter (40), Elite (60), Legend (80).
- **Free practice** lets you pick a drill at your highest unlocked stage; the stars you earn there count too.

## Spray warm-up

**Warm-up** is for staying on a moving target while you spray, before you play. Hold the left button to fire an SMG: 14 rounds a second, a 30-round magazine and an automatic 1.6 s reload. Each shot kicks the view up and a little sideways, so you have to pull down while you track. Targets strafe across a wide lane, stop, double back and sometimes jump.

It runs six 45-second rounds with 3-second breaks: Settle (no recoil), Spray 1, Spray 2, Spray 3, Spray switch (three targets; each takes 12 hits) and a Ready check. Scores are damage: the hits you landed out of the most a non-stop sprayer could fire.

After the Ready check you get a verdict against your usual level, the median of your last 10 first ready checks at the same recoil strength: **Ready** if you're within 5 points of it, otherwise **Not quite — one more?**, which runs one more ready check (judged, not saved). Your first three warm-ups build that baseline. Set **Recoil** to Light, Medium or Heavy on the home screen; each strength keeps its own baseline. Spray rounds are also in Free practice, with a best score per round and strength. None of this changes stages or stars.

## Glow and sound

- **Glow** adds soft halos around targets. If your computer can't keep up, the game turns Glow off for the session and tells you. Your saved setting doesn't change.
- Sound is generated in the browser, with no audio files. The home screen has volume, mute and an **On-target tick** (a quiet click while you're tracking a target).

## Match your game's sensitivity

1. In your game, find the mouse distance that turns you exactly 360°.
2. In the trainer, open ⚙ Sensitivity, click Measure and make the same swipe. Adjust with the − / + buttons until it reads 360°, then Save.
3. Enter your game's field of view (read as horizontal at 16:9).

Chrome and Edge give the page raw mouse input. Other browsers apply Windows' "Enhance pointer precision"; turn it off for accurate aim.

## Build and host

```
npm run build
```

`dist/` is a static site (about 150 kB gzipped). Any static host works; for GitHub Pages, publish the `dist/` folder.

## Tests

```
npm test
```

Game rules (stages, star goals, unlocks, scoring, motion, hints, saving, the screen flow, the Glow guard and sound fallbacks) are unit-tested. Star goals are checked against simulated players: a perfect one must get 3 ★ everywhere, and a sloppy one must clear the early stages but not 3 ★ the last ones. Rendering and pointer lock are checked in a browser.
