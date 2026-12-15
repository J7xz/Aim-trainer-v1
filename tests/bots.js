// Simulated players used to check star goals. Deterministic for a given seed.
import { Vector3 } from 'three';
import { createDrill, EYE } from '../src/drills/index.js';
import { getStage } from '../src/stages/stages.js';
import { createRng, randRange } from '../src/core/rng.js';
import { aimDirection } from '../src/core/aim.js';

const DT = 1 / 60;
const LAG_FRAMES = 9; // 150 ms
const JITTER_DEG = 0.25;
const SETTLE = 0.35;
const DEG = Math.PI / 180;

const centreOf = (t) => (t.kind === 'ball' ? t.position.clone() : t.position.clone().add(new Vector3(0, t.height / 2, 0)));
const dirTo = (p) => p.clone().sub(EYE).normalize();

function nearestIndex(targets, dir) {
  let best = 0, bestAng = Infinity;
  targets.forEach((t, i) => { const a = dirTo(centreOf(t)).angleTo(dir); if (a < bestAng) { bestAng = a; best = i; } });
  return best;
}

function jitter(dir, rng) {
  const yaw = Math.atan2(-dir.x, -dir.z) + randRange(rng, -JITTER_DEG, JITTER_DEG) * DEG;
  const pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))) + randRange(rng, -JITTER_DEG, JITTER_DEG) * DEG;
  return aimDirection(yaw, pitch);
}

/**
 * Play one stage with a simulated player.
 * perfect: aims at the nearest target's centre every frame; in Flick clicks 0.2 s after each spawn.
 * sloppy: aims where the target was predicted to be from what it saw 150 ms ago (so it reacts late to
 *   direction changes), plus ±0.25° jitter; takes 0.35 s to settle on a new
 *   Switch target; in Flick clicks 0.55 s after each spawn and 20% of clicks land 1.5 radii off.
 */
export function runBot(stageN, kind, seed = 1) {
  const stage = getStage(stageN);
  const drill = createDrill(stage.drillId, stage.params, createRng(seed));
  const rng = createRng(seed + 1000);
  const sloppy = kind === 'sloppy';
  let dir = aimDirection(0, 0);
  const history = [];
  let picked = -1;
  let pickedAt = 0;
  let lastSpawnKey = '';
  let spawnAt = 0;

  while (!drill.done) {
    const targets = drill.targets();
    const i = nearestIndex(targets, dir);
    if (i !== picked || drill.id === 'switch' && history.length && history[history.length - 1].i !== i) { picked = i; pickedAt = drill.elapsed; }
    const c = centreOf(targets[i]);
    history.push({ i, c });
    if (history.length > 60) history.shift();

    let aimPoint = c;
    if (sloppy) {
      // React to what was seen 150 ms ago, extrapolating that moment's velocity: steady motion is
      // tracked well, direction changes and jumps are noticed late (like a real player).
      const k = history.length - 1 - LAG_FRAMES;
      const past = history[Math.max(0, k)];
      const before = history[Math.max(0, k - 3)];
      if (past.i === i && before.i === i && k >= 3) {
        const vel = past.c.clone().sub(before.c).divideScalar(3 * DT);
        aimPoint = past.c.clone().addScaledVector(vel, LAG_FRAMES * DT);
      } else {
        aimPoint = c;
      }
      if (drill.id === 'switch' && drill.elapsed - pickedAt < SETTLE) aimPoint = c.clone().add(new Vector3(1.5, 0, 0));
    }
    dir = sloppy ? jitter(dirTo(aimPoint), rng) : dirTo(aimPoint);

    if (drill.id === 'flick') {
      const t = targets[0];
      const key = `${t.position.x.toFixed(4)},${t.position.y.toFixed(4)},${t.position.z.toFixed(4)}`;
      if (key !== lastSpawnKey) { lastSpawnKey = key; spawnAt = drill.elapsed; }
      const wait = sloppy ? 0.55 : 0.2;
      if (drill.elapsed - spawnAt >= wait) {
        let clickDir = dirTo(centreOf(t));
        if (sloppy && rng() < 0.2) clickDir = dirTo(centreOf(t).add(new Vector3(t.radius * 1.5, 0, 0)));
        drill.click({ origin: EYE.clone(), dir: clickDir });
        spawnAt = drill.elapsed; // a miss waits another full delay before retrying
      }
    }
    drill.update(DT, { origin: EYE.clone(), dir });
  }
  return { ...drill.result(), goals: stage.goals, drillId: stage.drillId };
}
