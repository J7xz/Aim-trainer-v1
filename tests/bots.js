// Simulated players used to check star goals. Deterministic for a given seed.
import { Vector3 } from 'three';
import { createDrill, EYE } from '../src/drills/index.js';
import { getStage } from '../src/stages/stages.js';
import { createRng, randRange } from '../src/core/rng.js';
import { aimDirection } from '../src/core/aim.js';

const DT = 1 / 60;
const DEG = Math.PI / 180;

// Sloppy player model
const LAG_FRAMES = 9; // sees the target 150 ms late
const JITTER_DEG = 0.25; // per-frame hand noise
const WOBBLE_DEG = 0.55; // slow drift around the target (hand tremor / correction)
const WOBBLE_HZ = [0.9, 1.6];
const SETTLE = 0.35; // seconds to settle on a new Switch target
const FLICK_REACTION = 0.25; // seconds before moving to a new Flick target
const FLICK_FITTS = 0.12; // seconds per bit: travel time = FITTS × log2(1 + angle / angular size)
const FLICK_FIND = 0.3; // extra seconds to find a target spawned outside the view
const FLICK_MISS = 0.2; // share of clicks that land 1.5 radii off
const VIEW_HALF_DEG = 45;

const centreOf = (t) => (t.kind === 'ball' ? t.position.clone() : t.position.clone().add(new Vector3(0, t.height / 2, 0)));
const dirTo = (p) => p.clone().sub(EYE).normalize();
const angularSizeDeg = (t, c) => {
  const size = t.kind === 'ball' ? 2 * t.radius : 0.5;
  return 2 * Math.atan(size / 2 / c.distanceTo(EYE)) / DEG;
};

function nearestIndex(targets, dir) {
  let best = 0, bestAng = Infinity;
  targets.forEach((t, i) => { const a = dirTo(centreOf(t)).angleTo(dir); if (a < bestAng) { bestAng = a; best = i; } });
  return best;
}

function offset(dir, yawDeg, pitchDeg) {
  const yaw = Math.atan2(-dir.x, -dir.z) + yawDeg * DEG;
  const pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))) + pitchDeg * DEG;
  return aimDirection(yaw, pitch);
}

/**
 * Play one stage with a simulated player.
 * perfect: aims at the nearest target's centre every frame; in Flick clicks 0.2 s after each spawn.
 * sloppy: a decent but imperfect player.
 *   Tracking: aims where it predicts the target to be from what it saw 150 ms ago (so it reacts late to
 *   direction changes), plus a slow ±0.55° wobble and ±0.25° jitter; takes 0.35 s to settle on a new Switch target.
 *   Flick: clicks after a reaction time plus a travel time that grows with the angle to the target and shrinks
 *   with its angular size (Fitts' law), plus extra time to find targets spawned outside the view; 20% of clicks
 *   land 1.5 radii off.
 */
export function runBot(stageN, kind, seed = 1) {
  const stage = getStage(stageN);
  const drill = createDrill(stage.drillId, stage.params, createRng(seed));
  const rng = createRng(seed + 1000);
  const sloppy = kind === 'sloppy';
  const wob = [randRange(rng, ...WOBBLE_HZ), randRange(rng, ...WOBBLE_HZ), randRange(rng, 0, 6.28), randRange(rng, 0, 6.28)];
  let dir = aimDirection(0, 0);
  const history = [];
  let picked = -1;
  let pickedAt = 0;
  let lastSpawnKey = '';
  let clickAt = 0;

  while (!drill.done) {
    const targets = drill.targets();
    const i = nearestIndex(targets, dir);
    if (i !== picked) { picked = i; pickedAt = drill.elapsed; }
    const c = centreOf(targets[i]);
    history.push({ i, c });
    if (history.length > 60) history.shift();

    if (drill.id === 'flick') {
      const t = targets[0];
      const key = `${t.position.x.toFixed(4)},${t.position.y.toFixed(4)},${t.position.z.toFixed(4)}`;
      if (key !== lastSpawnKey) {
        lastSpawnKey = key;
        if (sloppy) {
          const angle = dirTo(c).angleTo(dir) / DEG;
          const ahead = Math.abs(Math.atan2(c.x, -c.z)) / DEG;
          clickAt = drill.elapsed + FLICK_REACTION + FLICK_FITTS * Math.log2(1 + angle / angularSizeDeg(t, c)) + (ahead > VIEW_HALF_DEG ? FLICK_FIND : 0);
        } else {
          clickAt = drill.elapsed + 0.2;
        }
      }
      if (drill.elapsed >= clickAt) {
        let clickDir = dirTo(centreOf(t));
        const missed = sloppy && rng() < FLICK_MISS;
        if (missed) clickDir = dirTo(centreOf(t).add(new Vector3(t.radius * 1.5, 0, 0)));
        dir = clickDir;
        drill.click({ origin: EYE.clone(), dir: clickDir });
        if (missed) clickAt = drill.elapsed + 0.15; // a quick correction, then click again
      }
      drill.update(DT, { origin: EYE.clone(), dir });
      continue;
    }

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
      }
      if (drill.id === 'switch' && drill.elapsed - pickedAt < SETTLE) aimPoint = c.clone().add(new Vector3(1.5, 0, 0));
      const t = drill.elapsed * 2 * Math.PI;
      dir = offset(dirTo(aimPoint),
        WOBBLE_DEG * Math.sin(t * wob[0] + wob[2]) + randRange(rng, -JITTER_DEG, JITTER_DEG),
        WOBBLE_DEG * Math.sin(t * wob[1] + wob[3]) + randRange(rng, -JITTER_DEG, JITTER_DEG));
    } else {
      dir = dirTo(aimPoint);
    }
    drill.update(DT, { origin: EYE.clone(), dir });
  }
  return { ...drill.result(), goals: stage.goals, drillId: stage.drillId };
}
