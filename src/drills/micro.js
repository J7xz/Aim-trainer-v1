import { Vector3 } from 'three';
import { getParams } from './params.js';
import { createWander } from './motion.js';
import { isOnTarget, angularOffset } from '../core/aim.js';
import { createDrillBase, pct } from './base.js';

const DEG = Math.PI / 180;

export function createMicro(difficulty, rng) {
  const p = getParams('micro', difficulty);
  const centre = new Vector3(0, p.eyeHeight, -p.distance);
  const wander = createWander({ speed: p.speed, interval: p.interval, center: centre, halfExtent: new Vector3(...p.halfExtent) }, rng);
  const stats = { onTime: 0, elapsed: 0, crossings: 0 };
  const angRadius = Math.atan(p.radius / p.distance) / DEG;
  let prevSide = 0;
  const target = () => ({ kind: 'head', position: wander.position, radius: p.radius });

  const d = createDrillBase('micro', difficulty, (dt, aim) => {
    wander.update(dt);
    stats.elapsed += dt;
    if (isOnTarget(aim.origin, aim.dir, target())) stats.onTime += dt;
    const off = angularOffset(aim.origin, aim.dir, wander.position);
    if (Math.abs(off.right) < 3 * angRadius && Math.abs(off.up) < 3 * angRadius) {
      const side = Math.sign(off.right);
      if (side !== 0 && prevSide !== 0 && side !== prevSide) stats.crossings++;
      if (side !== 0) prevSide = side;
    } else {
      prevSide = 0;
    }
  });

  d.targets = () => [target()];
  d.hud = () => `On target: ${pct(stats.onTime, stats.elapsed)}%`;
  d.result = () => {
    const score = pct(stats.onTime, stats.elapsed);
    return { score, display: `${score}%`, detail: '', stats: { ...stats } };
  };
  return d;
}
