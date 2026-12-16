// The five spray round types (see docs/superpowers/specs/2026-12-16-spray-warmup-design.md) and SMG timing.

export const FIRE_RATE = 14; // shots per second
export const MAG = 30;
export const RELOAD = 1.6; // seconds
export const KILL_HITS = 12; // switch round: hits to take a target down
const EPS = 1e-9; // summed 1/14 steps drift; a shot due at exactly `to` belongs to the next step

const motion = (halfWidth, speed, segment, stopChance, doubleBackChance, jumpChance) =>
  ({ distance: 10, halfWidth, speed, segment, stopChance, doubleBackChance, jumpChance });

const SPRAY2 = motion(7.5, [3.0, 5.0], [0.4, 1.2], 0.15, 0.20, 0.10);

export const ROUNDS = Object.freeze([
  { id: 'settle', name: 'Settle', recoil: 0, targets: 1, motion: motion(5, [2.0, 3.0], [1.2, 2.0], 0, 0, 0) },
  { id: 'spray1', name: 'Spray 1', recoil: 0.5, targets: 1, motion: motion(6, [2.5, 4.0], [0.7, 1.6], 0.10, 0.10, 0) },
  { id: 'spray2', name: 'Spray 2', recoil: 0.8, targets: 1, motion: SPRAY2 },
  { id: 'spray3', name: 'Spray 3', recoil: 1, targets: 1, motion: motion(9, [4.0, 6.5], [0.2, 0.8], 0.15, 0.35, 0.2) },
  { id: 'switch', name: 'Spray switch', recoil: 1, targets: 3, motion: { ...SPRAY2, halfWidth: 9 } },
]);

export function getRound(id) {
  const r = ROUNDS.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown spray round: ${id}`);
  return r;
}

/**
 * SMG trigger, magazine and reload on absolute times, so the step size never changes how many shots fire.
 * `advance(from, to)` returns the times of the shots fired in [from, to).
 */
export function createGun() {
  const g = { ammo: MAG, trigger: false, nextShotAt: 0, reloadStart: null };
  g.press = (now) => { if (!g.trigger) { g.trigger = true; g.nextShotAt = Math.max(g.nextShotAt, now); } };
  g.release = () => { g.trigger = false; };
  g.reloading = (now) => (g.reloadStart == null ? 0 : Math.min(1, (now - g.reloadStart) / RELOAD));
  g.advance = (from, to) => {
    const fired = [];
    for (;;) {
      if (g.reloadStart != null) {
        const end = g.reloadStart + RELOAD;
        if (end >= to - EPS) break;
        g.ammo = MAG;
        g.reloadStart = null;
        g.nextShotAt = Math.max(g.nextShotAt, end);
      }
      if (!g.trigger || g.nextShotAt >= to - EPS) break;
      const t = Math.max(g.nextShotAt, from);
      fired.push(t);
      g.ammo--;
      g.nextShotAt = t + 1 / FIRE_RATE;
      if (g.ammo === 0) g.reloadStart = t;
    }
    return fired;
  };
  return g;
}

/** Shots fired by holding the trigger from 0 to `duration`: the most any round of that length can fire. */
export function maxShots(duration) {
  const g = createGun();
  g.press(0);
  return g.advance(0, duration).length;
}
