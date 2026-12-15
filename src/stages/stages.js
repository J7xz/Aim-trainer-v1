import { getParams, ANCHORS } from '../drills/params.js';
import { STAGE_COUNT, isUnlocked } from '../core/progress.js';

export const DRILL_ORDER = ['strafe', 'flick', 'switch', 'micro'];
const ANCHOR_T = [0, 0.25, 0.6, 0.85, 1]; // gentle, easy, medium, hard, extreme

// Star goals at t = 0 and t = 1, interpolated linearly. Tuned against simulated players (tests/goals.test.js):
// 1★ stays below what a decent-but-sloppy player scores on every stage (so the chain never stalls), and
// 3★ sits above that player from each drill's third stage on (so 3★ takes near-perfect aim).
const GOALS = {
  strafe: { from: [25, 50, 92], to: [40, 65, 96] },
  flick: { from: [3000, 8000, 16000], to: [6000, 12000, 20000] },
  switch: { from: [12, 24, 40], to: [24, 45, 70] },
  micro: { from: [12, 40, 86], to: [16, 55, 94] },
};

const lerp = (a, b, f) => a + (b - a) * f;

function interpolate(drillId, t) {
  let i = 0;
  while (i < ANCHOR_T.length - 2 && t > ANCHOR_T[i + 1]) i++;
  const f = (t - ANCHOR_T[i]) / (ANCHOR_T[i + 1] - ANCHOR_T[i]);
  const a = getParams(drillId, ANCHORS[i]);
  const b = getParams(drillId, ANCHORS[i + 1]);
  const out = { ...a };
  for (const k of Object.keys(a)) {
    if (typeof a[k] === 'number') out[k] = lerp(a[k], b[k], f);
    else if (Array.isArray(a[k])) out[k] = a[k].map((v, j) => lerp(v, b[k][j], f));
  }
  return out;
}

function twists(drillId, t, params) {
  if (drillId === 'strafe') return { ...params, figures: t >= 0.55 ? 2 : 1 };
  if (drillId === 'flick') return { ...params, shrink: t >= 0.4 };
  if (drillId === 'switch') return { ...params, count: t >= 0.4 ? 4 : 3, strafing: t >= 0.75 };
  return { ...params, depthDrift: t >= 0.5 };
}

function goalsFor(drillId, t) {
  const { from, to } = GOALS[drillId];
  return from.map((g, i) => {
    const v = lerp(g, to[i], t);
    return drillId === 'flick' ? Math.round(v / 100) * 100 : Math.round(v);
  });
}

export function stagesOfDrill(drillId) {
  const i = DRILL_ORDER.indexOf(drillId);
  const out = [];
  for (let n = i + 1; n <= STAGE_COUNT; n += DRILL_ORDER.length) out.push(n);
  return out;
}

export function getStage(n) {
  if (!Number.isInteger(n) || n < 1 || n > STAGE_COUNT) throw new Error(`No stage ${n}`);
  const drillId = DRILL_ORDER[(n - 1) % DRILL_ORDER.length];
  const ns = stagesOfDrill(drillId);
  const t = ns.indexOf(n) / (ns.length - 1);
  return { n, drillId, t, params: twists(drillId, t, interpolate(drillId, t)), goals: goalsFor(drillId, t) };
}

/** Highest unlocked stage of this drill, or the drill's first stage when none is unlocked. */
export function practiceStage(drillId, progress) {
  const ns = stagesOfDrill(drillId);
  let best = ns[0];
  for (const n of ns) if (isUnlocked(progress, n)) best = n;
  return best;
}
