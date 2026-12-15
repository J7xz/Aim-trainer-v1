# Light Aim Trainer

A small first-person aim trainer that runs in a browser tab. Four 45-second drills (Strafe Track, Flick, Switch, Micro) on Easy, Medium or Hard, a one-click Warm-up that runs all four, and sensitivity matching by a 360° swipe so it works with any game. Scores stay in your browser.

## Run it

```
npm install
npm run dev
```

Open the address it prints (http://localhost:5173). Click a drill: the page captures your mouse. Press Esc to pause.

## Match your game's sensitivity

1. In your game, find the mouse distance that turns you exactly 360°.
2. In the trainer, open ⚙ Sensitivity, click Measure and make the same swipe. Adjust with the − / + buttons until it reads 360°, then Save.
3. Enter your game's field of view (read as horizontal at 16:9).

Chrome and Edge give the page raw mouse input. Other browsers apply Windows' "Enhance pointer precision"; turn it off for accurate aim.

## Build and host

```
npm run build
```

`dist/` is a static site (about 140 kB gzipped). Any static host works; for GitHub Pages, publish the `dist/` folder.

## Tests

```
npm test
```

Game rules (scoring, motion, hints, saving, the screen flow) are unit-tested; rendering and pointer lock are checked in a browser.
