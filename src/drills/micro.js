import { Vector3 } from 'three';
import { createWander } from './motion.js';
import { isOnTarget, angularOffset } from '../core/aim.js';
import { createDrillBase, pct } from './base.js';

const DEG = Math.PI / 180;
const DEPTH_DRIFT = 2; // ±2 m around the 10 m centre: -8..-12

export function createMicro(p, rng) {
  const centre = new Vector3(0, p.eyeHeight, -p.distance);
  const halfExtent = new Vector3(p.halfExtent[0], p.halfExtent[1], p.depthDrift ? DEPTH_DRIFT : p.halfExtent[2]);
  // Start off the crosshair by at least 3 radii, so no free on-target time at the start.
  const side = rng() < 0.5 ? -1 : 1;
  const start = centre.clone().add(new Vector3(side * Math.min(halfExtent.x, 3 * p.radius), Math.min(halfExtent.y, p.radius), 0));
  const wander = createWander({ speed: p.speed, interval: p.interval, center: centre, halfExtent, start }, rng);
  const stats = { onTime: 0, elapsed: 0, crossings: 0 };
  let prevSide = 0;
  const target = () => ({ kind: 'ball', position: wander.position, radius: p.radius });

  const d = createDrillBase('micro', (dt, aim) => {
    wander.update(dt);
    stats.elapsed += dt;
    const on = isOnTarget(aim.origin, aim.dir, target());
    d.mark(dt, on);
    if (on) stats.onTime += dt;
    const off = angularOffset(aim.origin, aim.dir, wander.position);
    const angRadius = Math.atan(p.radius / -wander.position.z) / DEG;
    if (Math.abs(off.right) < 3 * angRadius && Math.abs(off.up) < 3 * angRadius) {
      const s = Math.sign(off.right);
      if (s !== 0 && prevSide !== 0 && s !== prevSide) stats.crossings++;
      if (s !== 0) prevSide = s;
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
