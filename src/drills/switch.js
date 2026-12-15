import { Vector3 } from 'three';
import { createWander } from './motion.js';
import { isOnTarget, aimDirection } from '../core/aim.js';
import { randRange } from '../core/rng.js';
import { createDrillBase, EYE } from './base.js';

const DEG = Math.PI / 180;
const WANDER_EXTENT = new Vector3(3, 0, 1.5);
const STRAFE_EXTENT = new Vector3(3, 0, 0);
const MIN_GAP = 2.0; // metres between a new target and the others (1.5 m required, margin for drift)

export function createSwitch(p, rng) {
  const stats = { kills: 0, switchTime: 0, onTime: 0 };
  const count = p.count ?? 3;
  const motion = p.strafing
    ? { speed: Math.max(p.speed * 2, 1.5), interval: [0.3, 0.8], halfExtent: STRAFE_EXTENT }
    : { speed: p.speed, interval: p.interval, halfExtent: WANDER_EXTENT };
  const slots = [];

  function spawn(skip = -1) {
    let centre;
    for (let attempt = 0; attempt < 40; attempt++) {
      const yaw = randRange(rng, -p.yawSpread, p.yawSpread) * DEG;
      centre = EYE.clone().addScaledVector(aimDirection(yaw, 0), randRange(rng, ...p.distance)).setY(0);
      if (slots.every((s, i) => i === skip || !s || s.wander.position.distanceTo(centre) >= MIN_GAP)) break;
    }
    return { wander: createWander({ ...motion, center: centre }, rng), progress: 0 };
  }
  for (let i = 0; i < count; i++) slots.push(spawn(i));
  const asTarget = (s) => ({ kind: 'body', position: s.wander.position, height: p.height });

  const d = createDrillBase('switch', (dt, aim) => {
    for (const s of slots) s.wander.update(dt);
    const i = slots.findIndex((s) => isOnTarget(aim.origin, aim.dir, asTarget(s)));
    d.mark(dt, i >= 0);
    if (i < 0) { stats.switchTime += dt; return; }
    stats.onTime += dt;
    slots[i].progress += dt;
    if (slots[i].progress >= p.killTime - 1e-9) {
      stats.kills++;
      d.events.push({ type: 'kill', point: slots[i].wander.position.clone().setY(p.height / 2), points: 1 });
      slots[i] = spawn(i);
    }
  });

  d.targets = () => slots.map(asTarget);
  /** 0..1 fill per target, for drawing the kill progress. */
  d.progress = () => slots.map((s) => Math.min(1, s.progress / p.killTime));
  d.hud = () => `Kills: ${stats.kills}`;
  d.result = () => ({ score: stats.kills, display: `${stats.kills}`, detail: '', stats: { ...stats } });
  return d;
}
