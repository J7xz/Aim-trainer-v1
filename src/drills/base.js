import { Vector3 } from 'three';

export const DURATION = 45;
export const EYE = new Vector3(0, 1.6, 0);

/**
 * Shared timing for every drill. `step(dt, aim)` is called with dt cut so the drill ends exactly at DURATION.
 * Returns the drill object; each drill fills in targets/hud/result/click.
 */
export function createDrillBase(id, difficulty, step) {
  const d = {
    id,
    difficulty,
    elapsed: 0,
    done: false,
    update(dt, aim) {
      if (d.done) return;
      const s = Math.min(Math.max(dt, 0), DURATION - d.elapsed);
      d.elapsed += s;
      step(s, aim);
      if (d.elapsed >= DURATION - 1e-9) { d.elapsed = DURATION; d.done = true; }
    },
    click() {},
  };
  return d;
}

export const pct = (part, whole) => (whole > 0 ? Math.round((100 * part) / whole) : 0);
