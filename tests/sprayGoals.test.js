import { test, expect } from 'vitest';
import * as THREE from 'three';
import { createSprayDrill } from '../src/spray/drill.js';
import { DURATION, EYE } from '../src/drills/base.js';
import { aimDirection } from '../src/core/aim.js';
import { createRng } from '../src/core/rng.js';

// Simulated sprayers: the view is what the player controls; the drill fires along view + recoil.
const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5];

const centre = (t) => t.position.clone().add(new THREE.Vector3(0, t.height / 2, 0));
const viewTo = (p) => {
  const v = p.clone().sub(EYE);
  return { yaw: Math.atan2(-v.x, -v.z), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) };
};

/** The target a bot tracks: in the switch round, the one closest to going down (ties: nearest). */
function pickTarget(d) {
  const ts = d.targets();
  const fills = d.progress();
  if (!fills.length) return 0;
  let best = 0;
  ts.forEach((t, i) => {
    if (fills[i] > fills[best] || (fills[i] === fills[best] && t.position.z > ts[best].position.z)) best = i;
  });
  return best;
}

function run(bot, roundId, strength, seed) {
  const d = createSprayDrill(roundId, strength, createRng(seed));
  const history = []; // past target centres, newest last
  d.setTrigger(true);
  for (let i = 0; i < Math.round(DURATION / DT); i++) {
    const t = d.targets()[pickTarget(d)];
    history.push(centre(t));
    const k = history.length - 1 - bot.lagSteps;
    let seen = history[Math.max(0, k)];
    if (bot.lagSteps && k > 0) {
      // Like a real player: lead the target by the velocity it had when last seen.
      const vel = seen.clone().sub(history[k - 1]).divideScalar(DT);
      seen = seen.clone().addScaledVector(vel, bot.lagSteps * DT);
    }
    const want = viewTo(seen);
    const r = d.recoilOffset();
    const view = { yaw: want.yaw - r.yaw * bot.comp, pitch: want.pitch - r.pitch * bot.comp };
    d.update(DT, { origin: EYE.clone(), dir: aimDirection(view.yaw + r.yaw, view.pitch + r.pitch) });
  }
  return d.result().score;
}

const PERFECT = { lagSteps: 0, comp: 1 };
const LAGGY = { lagSteps: 9, comp: 0.7 }; // reacts 150 ms late (leading by old velocity), pulls down 70% of the recoil

const median = (bot, roundId, strength = 'medium') => {
  const s = SEEDS.map((seed) => run(bot, roundId, strength, seed)).sort((a, b) => a - b);
  return s[2];
};

test('a perfect sprayer scores high everywhere', () => {
  for (const r of ['settle', 'spray1', 'spray2', 'spray3', 'switch']) expect(median(PERFECT, r), r).toBeGreaterThanOrEqual(85);
});

test('a laggy sprayer does well on Settle and clearly worse on Spray 3', () => {
  expect(median(LAGGY, 'settle')).toBeGreaterThanOrEqual(60);
  expect(median(LAGGY, 'settle') - median(LAGGY, 'spray3')).toBeGreaterThanOrEqual(15);
});

test('laggy scores never rise from Settle to Spray 3', () => {
  const s = ['settle', 'spray1', 'spray2', 'spray3'].map((r) => median(LAGGY, r));
  for (let i = 1; i < s.length; i++) expect(s[i], `${s}`).toBeLessThanOrEqual(s[i - 1] + 2);
});

const NO_PULL = { lagSteps: 0, comp: 0 }; // tracks perfectly but never pulls down against the recoil

test('not pulling down clearly costs at Medium, and Heavy costs more than Light', () => {
  expect(median(NO_PULL, 'spray3', 'medium')).toBeLessThanOrEqual(70);
  expect(median(NO_PULL, 'spray3', 'heavy')).toBeLessThan(median(NO_PULL, 'spray3', 'light') - 15);
});

test('report', () => {
  const rows = ['settle', 'spray1', 'spray2', 'spray3', 'switch'].map((r) => `${r}: perfect ${median(PERFECT, r)} laggy ${median(LAGGY, r)}`);
  console.log(rows.join('\n'));
});
