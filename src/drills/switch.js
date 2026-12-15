import { Vector3 } from 'three';
import { getParams } from './params.js';
import { createWander } from './motion.js';
import { isOnTarget, aimDirection } from '../core/aim.js';
import { randRange } from '../core/rng.js';
import { createDrillBase, EYE } from './base.js';

const DEG = Math.PI / 180;
const HALF_EXTENT = new Vector3(3, 0, 1.5);

export function createSwitch(difficulty, rng) {
  const p = getParams('switch', difficulty);
  const stats = { kills: 0, switchTime: 0, onTime: 0 };

  function spawn() {
    const yaw = randRange(rng, -p.yawSpread, p.yawSpread) * DEG;
    const centre = EYE.clone().addScaledVector(aimDirection(yaw, 0), randRange(rng, ...p.distance)).setY(0);
    const wander = createWander({ speed: p.speed, interval: p.interval, center: centre, halfExtent: HALF_EXTENT }, rng);
    return { wander, progress: 0 };
  }
  const slots = Array.from({ length: p.count }, spawn);
  const asTarget = (s) => ({ kind: 'body', position: s.wander.position, height: p.height });

  const d = createDrillBase('switch', difficulty, (dt, aim) => {
    for (const s of slots) s.wander.update(dt);
    const i = slots.findIndex((s) => isOnTarget(aim.origin, aim.dir, asTarget(s)));
    if (i < 0) { stats.switchTime += dt; return; }
    stats.onTime += dt;
    slots[i].progress += dt;
    if (slots[i].progress >= p.killTime - 1e-9) {
      stats.kills++;
      slots[i] = spawn();
    }
  });

  d.targets = () => slots.map(asTarget);
  /** 0..1 fill per target, for drawing the kill progress. */
  d.progress = () => slots.map((s) => Math.min(1, s.progress / p.killTime));
  d.hud = () => `Kills: ${stats.kills}`;
  d.result = () => ({ score: stats.kills, display: `${stats.kills}`, detail: '', stats: { ...stats } });
  return d;
}
