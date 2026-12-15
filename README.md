# Light Aim Trainer

A small first-person aim trainer that runs in a browser tab. You shoot glowing targets in an indoor range across a 30-stage ladder built from four 45-second drills (Strafe Track, Flick, Switch, Micro). It also has a one-click Warm-up and sensitivity matching by a 360° swipe, so it works with any game. Progress stays in your browser.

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
- **Warm-up** runs one stage of each drill, and **Free practice** lets you pick a drill. Both use your highest unlocked stage of that drill, and the stars you earn there count too.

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
