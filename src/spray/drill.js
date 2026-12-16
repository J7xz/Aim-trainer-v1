import { Vector3 } from 'three';
import { isOnTarget } from '../core/aim.js';
import { createDrillBase, pct, DURATION } from '../drills/base.js';
import { createRecoil } from './recoil.js';
import { createSprayMotion } from './motion.js';
import { getRound, createGun, maxShots, KILL_HITS, MAG } from './rounds.js';
import { randRange } from '../core/rng.js';

const SWITCH_DEPTHS = [10, 12, 14];
const MAX_SHOTS = maxShots(DURATION);

/**
 * One spray round: hold the trigger to fire at the strafing figure(s). Shots in a step fly along the aim
 * given to update(), which the caller has already offset by recoilOffset(); each shot then kicks the recoil.
 * Score = damage %: hits out of the shots a non-stop sprayer fires in the round.
 */
export function createSprayDrill(roundId, strength, rng) {
  const round = getRound(roundId);
  const multi = round.targets > 1;
  const depths = multi ? SWITCH_DEPTHS : [round.motion.distance];
  const spawn = (distance, startX) => createSprayMotion({ ...round.motion, distance }, rng, startX);
  const motions = depths.map((z) => spawn(z));
  const hitsOn = depths.map(() => 0);
  const recoil = createRecoil(strength, round.recoil, rng);
  const gun = createGun();
  let hits = 0;
  let shots = 0;

  const targets = () => motions.map((m) => ({ kind: 'body', position: m.position, height: m.height }));
  const centre = (m) => new Vector3(m.position.x, m.position.y + m.height / 2, m.position.z);

  /** Index of the nearest target the aim ray passes through, or -1. */
  function targetUnder(aim) {
    let best = -1;
    targets().forEach((t, i) => {
      if (isOnTarget(aim.origin, aim.dir, t) && (best < 0 || t.position.z > motions[best].position.z)) best = i;
    });
    return best;
  }

  const d = createDrillBase('spray', (dt, aim) => {
    const to = d.elapsed;
    const from = to - dt;
    for (const m of motions) m.update(dt);
    const under = targetUnder(aim);
    d.mark(dt, under >= 0);
    const fired = gun.advance(from, to).length;
    for (let i = 0; i < fired; i++) {
      shots++;
      d.events.push({ type: 'shot' });
      if (under >= 0) {
        hits++;
        const m = motions[under];
        d.events.push({ type: 'sprayHit', index: under, point: centre(m) });
        if (multi && ++hitsOn[under] >= KILL_HITS) {
          d.events.push({ type: 'sprayKill', index: under, point: centre(m) });
          motions[under] = spawn(depths[under], randRange(rng, -round.motion.halfWidth, round.motion.halfWidth));
          hitsOn[under] = 0;
        }
      }
      recoil.kick();
      if (gun.ammo === 0) d.events.push({ type: 'reload' });
    }
    recoil.update(dt, gun.trigger && gun.reloadStart == null);
  });

  d.setTrigger = (down) => { if (down) gun.press(d.elapsed); else gun.release(); };
  d.targets = targets;
  d.progress = () => (multi ? hitsOn.map((h) => h / KILL_HITS) : []);
  d.recoilOffset = () => recoil.offset;
  d.ammo = () => ({ left: gun.ammo, reloading: gun.reloading(d.elapsed) });
  d.hud = () => {
    const possible = maxShots(d.elapsed);
    const ammo = gun.reloadStart != null ? 'Reloading' : `${gun.ammo}/${MAG}`;
    return `Damage ${pct(hits, possible)}% · ${ammo}`;
  };
  d.result = () => {
    const score = pct(hits, MAX_SHOTS);
    return { score, display: `${score}%`, detail: `Accuracy ${pct(hits, shots)}% · ${hits} hits`, stats: { hits, shots, maxShots: MAX_SHOTS } };
  };
  return d;
}
