import { randRange } from '../core/rng.js';

const DEG = Math.PI / 180;

/** Vertical climb per shot, in degrees, for each recoil strength setting. */
export const RECOIL_CLIMB_DEG = Object.freeze({ light: 0.22, medium: 0.32, heavy: 0.45 });
const SIDE_STEP_DEG = 0.10; // max sideways step per shot
const SIDE_MAX_DEG = 1.2; // the sideways offset never wanders further than this
const PLATEAU_SHOTS = 28; // 2 s at 14 shots/s: the climb stops growing after this
const RECOVER_SECONDS = 0.3;

/**
 * SMG recoil as an offset (radians) added to the player's view. `kick()` once per shot; `update(dt, firing)`
 * every step: while not firing the offset returns to zero within 0.3 s. `scale` is the round's recoil share.
 */
export function createRecoil(strength, scale, rng) {
  const climb = (RECOIL_CLIMB_DEG[strength] ?? RECOIL_CLIMB_DEG.medium) * scale * DEG;
  const sideStep = SIDE_STEP_DEG * scale * DEG;
  const sideMax = SIDE_MAX_DEG * scale * DEG;
  const offset = { yaw: 0, pitch: 0 };
  let shots = 0; // shots since the offset last returned to zero
  let release = null; // offset when the trigger was let go

  const toward = (v, from, dt) => {
    const step = (Math.abs(from) / RECOVER_SECONDS) * dt;
    return Math.abs(v) <= step ? 0 : v - Math.sign(v) * step;
  };

  return {
    offset,
    kick() {
      release = null;
      if (shots < PLATEAU_SHOTS) offset.pitch += climb;
      shots++;
      if (sideStep > 0) offset.yaw = Math.max(-sideMax, Math.min(sideMax, offset.yaw + randRange(rng, -sideStep, sideStep)));
    },
    update(dt, firing) {
      if (firing) { release = null; return; }
      if (offset.yaw === 0 && offset.pitch === 0) { shots = 0; return; }
      release ??= { yaw: offset.yaw, pitch: offset.pitch };
      offset.yaw = toward(offset.yaw, release.yaw, dt);
      offset.pitch = toward(offset.pitch, release.pitch, dt);
      if (offset.yaw === 0 && offset.pitch === 0) { shots = 0; release = null; }
    },
    reset() { offset.yaw = 0; offset.pitch = 0; shots = 0; release = null; },
  };
}
