import { Vector3 } from 'three';
import { isOnTarget, aimDirection, angularOffset } from '../core/aim.js';
import { randRange } from '../core/rng.js';
import { createDrillBase, EYE } from './base.js';

const DEG = Math.PI / 180;
const MISS_PENALTY = 25;
const MIN_Y = 0.8;
const MAX_Y = 2.6;
const SHRINK_TIME = 1.5; // seconds to shrink to half size (shrink twist)
const hitPoints = (t) => Math.round(100 + 200 * Math.max(0, 1 - t / 1.5));

export function createFlick(p, rng) {
  const stats = { hits: 0, misses: 0, accuracy: 0, avgTime: 0, overshoots: 0, undershoots: 0 };
  let score = 0;
  let totalHitTime = 0;
  let lastAimDir = aimDirection(0, 0);
  let spawnAimDir = lastAimDir.clone();
  let spawnTime = 0;
  const target = { kind: 'ball', position: new Vector3(), radius: p.radius };

  function spawn() {
    // Spawned around the room's front (yaw 0), so the player stays facing the back wall.
    const yaw = rng() < p.outsideViewChance
      ? (rng() < 0.5 ? -1 : 1) * randRange(rng, ...p.outsideYaw)
      : randRange(rng, -p.yawSpread, p.yawSpread);
    const pitch = randRange(rng, -p.pitchSpread, p.pitchSpread);
    const point = EYE.clone().addScaledVector(aimDirection(yaw * DEG, pitch * DEG), randRange(rng, ...p.distance));
    point.y = Math.min(MAX_Y, Math.max(MIN_Y, point.y));
    target.position.copy(point);
    target.radius = p.radius;
    spawnAimDir = lastAimDir.clone();
    spawnTime = d.elapsed;
  }

  const d = createDrillBase('flick', (dt, aim) => {
    lastAimDir = aim.dir.clone();
    if (p.shrink) target.radius = p.radius * (1 - 0.5 * Math.min(1, (d.elapsed - spawnTime) / SHRINK_TIME));
    d.mark(dt, isOnTarget(aim.origin, aim.dir, target));
  });

  d.click = (aim) => {
    if (d.done) return;
    lastAimDir = aim.dir.clone();
    if (isOnTarget(aim.origin, aim.dir, target)) {
      const t = d.elapsed - spawnTime;
      const points = hitPoints(t);
      score += points;
      stats.hits++;
      totalHitTime += t;
      d.combo++;
      d.events.push({ type: 'hit', point: target.position.clone(), points });
      spawn();
    } else {
      stats.misses++;
      score = Math.max(0, score - MISS_PENALTY);
      d.combo = 0;
      d.events.push({ type: 'miss', point: null, points: -MISS_PENALTY });
      const tOff = angularOffset(aim.origin, spawnAimDir, target.position);
      const aOff = angularOffset(aim.origin, spawnAimDir, aim.origin.clone().add(aim.dir));
      const along = (aOff.right - tOff.right) * tOff.right + (aOff.up - tOff.up) * tOff.up;
      if (along > 0) stats.overshoots++; else stats.undershoots++;
    }
    const shots = stats.hits + stats.misses;
    stats.accuracy = shots ? stats.hits / shots : 0;
    stats.avgTime = stats.hits ? totalHitTime / stats.hits : 0;
  };

  const detail = () => `${stats.hits} hit${stats.hits === 1 ? '' : 's'} · ${Math.round(stats.accuracy * 100)}% · ${stats.avgTime.toFixed(2)} s avg`;
  d.targets = () => [target];
  d.hud = () => `Score: ${score}`;
  d.result = () => ({ score, display: `${score}`, detail: detail(), stats: { ...stats } });
  spawn();
  return d;
}
