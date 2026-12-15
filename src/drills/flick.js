import { Vector3 } from 'three';
import { getParams } from './params.js';
import { isOnTarget, aimDirection, angularOffset } from '../core/aim.js';
import { randRange } from '../core/rng.js';
import { createDrillBase, EYE } from './base.js';

const DEG = Math.PI / 180;
const MISS_PENALTY = 25;
const hitPoints = (t) => Math.round(100 + 200 * Math.max(0, 1 - t / 1.5));

export function createFlick(difficulty, rng) {
  const p = getParams('flick', difficulty);
  const stats = { hits: 0, misses: 0, accuracy: 0, avgTime: 0, overshoots: 0, undershoots: 0 };
  let score = 0;
  let totalHitTime = 0;
  let lastAimDir = aimDirection(0, 0);
  let spawnAimDir = lastAimDir.clone();
  let spawnTime = 0;
  const target = { kind: 'body', position: new Vector3(), height: p.height };

  function spawn() {
    // Spawned around the room's front (yaw 0), so the player stays facing the back wall.
    let yaw;
    if (rng() < p.outsideViewChance) {
      yaw = (rng() < 0.5 ? -1 : 1) * randRange(rng, ...p.outsideYaw);
    } else {
      yaw = randRange(rng, -p.yawSpread, p.yawSpread);
    }
    const pitch = randRange(rng, -p.pitchSpread, p.pitchSpread);
    const dist = randRange(rng, ...p.distance);
    const point = EYE.clone().addScaledVector(aimDirection(yaw * DEG, pitch * DEG), dist);
    target.position.set(point.x, Math.max(0, point.y - p.height / 2), point.z);
    spawnAimDir = lastAimDir.clone();
    spawnTime = d.elapsed;
  }

  const d = createDrillBase('flick', difficulty, (dt, aim) => {
    lastAimDir = aim.dir.clone();
  });

  d.click = (aim) => {
    if (d.done) return;
    lastAimDir = aim.dir.clone();
    if (isOnTarget(aim.origin, aim.dir, target)) {
      const t = d.elapsed - spawnTime;
      score += hitPoints(t);
      stats.hits++;
      totalHitTime += t;
      spawn();
    } else {
      stats.misses++;
      score = Math.max(0, score - MISS_PENALTY);
      const centre = target.position.clone().setY(target.position.y + target.height / 2);
      const tOff = angularOffset(aim.origin, spawnAimDir, centre);
      const aOff = angularOffset(aim.origin, spawnAimDir, aim.origin.clone().add(aim.dir));
      const along = (aOff.right - tOff.right) * tOff.right + (aOff.up - tOff.up) * tOff.up;
      if (along > 0) stats.overshoots++; else stats.undershoots++;
    }
    const shots = stats.hits + stats.misses;
    stats.accuracy = shots ? stats.hits / shots : 0;
    stats.avgTime = stats.hits ? totalHitTime / stats.hits : 0;
  };

  d.targets = () => [target];
  d.hud = () => `Score: ${score}`;
  const detail = () => `${stats.hits} hit${stats.hits === 1 ? '' : 's'} · ${Math.round(stats.accuracy * 100)}% · ${stats.avgTime.toFixed(2)} s avg`;
  d.result = () => ({ score, display: `${score}`, detail: detail(), stats: { ...stats } });
  spawn();
  return d;
}
