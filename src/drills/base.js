import { Vector3 } from 'three';

export const DURATION = 45;
export const EYE = new Vector3(0, 1.6, 0);

/**
 * Shared timing and feedback for every drill. `step(dt, aim)` is called with dt cut so the drill ends
 * exactly at DURATION. Drills push FeedbackEvents to `events` and call `mark(dt, onTarget)` each step.
 */
export function createDrillBase(id, step) {
  const d = {
    id,
    elapsed: 0,
    done: false,
    onTarget: false,
    streak: 0,
    combo: 0,
    events: [],
    update(dt, aim) {
      if (d.done) return;
      const s = Math.min(Math.max(dt, 0), DURATION - d.elapsed);
      d.elapsed += s;
      step(s, aim);
      if (d.elapsed >= DURATION - 1e-9) { d.elapsed = DURATION; d.done = true; }
    },
    mark(dt, on) {
      d.onTarget = on;
      d.streak = on ? d.streak + dt : 0;
    },
    drainEvents() { return d.events.splice(0); },
    click() {},
  };
  return d;
}

export const pct = (part, whole) => (whole > 0 ? Math.round((100 * part) / whole) : 0);
