import { getParams } from './params.js';
import { createStrafeMotion } from './motion.js';
import { isOnTarget } from '../core/aim.js';
import { createDrillBase, pct } from './base.js';

const AFTER_WINDOW = 0.4; // seconds after an event that off-target time is blamed on it

export function createStrafeTrack(difficulty, rng) {
  const motion = createStrafeMotion(getParams('strafe', difficulty), rng);
  const stats = { onTime: 0, elapsed: 0, offAfterReverse: 0, offAfterJumpSlide: 0, offOther: 0 };
  const target = () => ({ kind: 'body', position: motion.position, height: motion.height });

  const d = createDrillBase('strafe', difficulty, (dt, aim) => {
    motion.update(dt);
    stats.elapsed += dt;
    if (isOnTarget(aim.origin, aim.dir, target())) { stats.onTime += dt; return; }
    const last = motion.events[motion.events.length - 1];
    if (last && motion.time - last.t <= AFTER_WINDOW) {
      if (last.type === 'reverse') stats.offAfterReverse += dt;
      else stats.offAfterJumpSlide += dt;
    } else {
      stats.offOther += dt;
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
