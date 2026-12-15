import { createStrafeMotion } from './motion.js';
import { isOnTarget } from '../core/aim.js';
import { createDrillBase, pct } from './base.js';

const AFTER_WINDOW = 0.4; // seconds after an event that off-target time is blamed on it
const SECOND_FIGURE_DEPTH = 3; // the second figure strafes 3 m further back

export function createStrafeTrack(p, rng) {
  const motions = [createStrafeMotion(p, rng)];
  if ((p.figures ?? 1) > 1) motions.push(createStrafeMotion({ ...p, distance: p.distance + SECOND_FIGURE_DEPTH }, rng));
  const stats = { onTime: 0, elapsed: 0, offAfterReverse: 0, offAfterJumpSlide: 0, offOther: 0, windowTime: 0 };
  const targets = () => motions.map((m) => ({ kind: 'body', position: m.position, height: m.height }));

  function lastEvent() {
    let last = null;
    for (const m of motions) {
      const e = m.events[m.events.length - 1];
      if (e && (!last || e.t > last.t)) last = e;
    }
    return last;
  }

  const d = createDrillBase('strafe', (dt, aim) => {
    for (const m of motions) m.update(dt);
    stats.elapsed += dt;
    const now = motions[0].time;
    const last = lastEvent();
    const inWindow = last && now - last.t <= AFTER_WINDOW;
    if (inWindow && last.type === 'reverse') stats.windowTime += dt;
    const on = targets().some((t) => isOnTarget(aim.origin, aim.dir, t));
    d.mark(dt, on);
    if (on) { stats.onTime += dt; return; }
    if (inWindow) {
      if (last.type === 'reverse') stats.offAfterReverse += dt;
      else stats.offAfterJumpSlide += dt;
    } else {
      stats.offOther += dt;
    }
  });

  d.targets = targets;
  d.hud = () => `On target: ${pct(stats.onTime, stats.elapsed)}%`;
  d.result = () => {
    const score = pct(stats.onTime, stats.elapsed);
    return { score, display: `${score}%`, detail: '', stats: { ...stats } };
  };
  return d;
}
