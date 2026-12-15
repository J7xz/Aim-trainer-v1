import { test, expect } from 'vitest';
import { runBot } from './bots.js';
import { getStage, stagesOfDrill, DRILL_ORDER } from '../src/stages/stages.js';
import { starsFor } from '../src/core/progress.js';

const SEEDS = [1, 2, 3, 4, 5];
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const cache = new Map();
/** Median score of a bot over five seeds, and the stars that median earns. */
function play(n, kind) {
  const key = `${n}:${kind}`;
  if (!cache.has(key)) {
    const score = median(SEEDS.map((s) => runBot(n, kind, s).score));
    cache.set(key, { score, stars: starsFor(score, getStage(n).goals) });
  }
  return cache.get(key);
}

test('perfect bot gets 3★ on every stage, on every seed', () => {
  for (let n = 1; n <= 30; n++) for (const s of SEEDS) {
    expect([n, s, starsFor(runBot(n, 'perfect', s).score, getStage(n).goals)]).toEqual([n, s, 3]);
  }
});

test('sloppy bot (median of 5 seeds) gets ≥1★ on the first two stages of every drill', () => {
  for (let n = 1; n <= 8; n++) expect([n, play(n, 'sloppy').stars >= 1]).toEqual([n, true]);
});

test('3★ is demanding: sloppy bot (median) gets ≤2★ beyond the first two stages of each drill', () => {
  for (const d of DRILL_ORDER) for (const n of stagesOfDrill(d).slice(2)) {
    expect([n, play(n, 'sloppy').stars <= 2]).toEqual([n, true]);
  }
});

test('stages never get easier for the sloppy bot: its stars never rise along a drill', () => {
  for (const d of DRILL_ORDER) {
    const s = stagesOfDrill(d).map((n) => play(n, 'sloppy').stars);
    for (let i = 1; i < s.length; i++) expect([d, i, s[i] <= s[i - 1]]).toEqual([d, i, true]);
  }
});

test('the bot feels stage difficulty: sloppy score as a share of perfect falls from first to last stage', () => {
  // A share, because Switch kill counts rise with faster kill times even as the stage gets harder.
  const share = (n) => play(n, 'sloppy').score / play(n, 'perfect').score;
  for (const d of DRILL_ORDER) {
    const ns = stagesOfDrill(d);
    expect([d, share(ns[ns.length - 1]) < share(ns[0])]).toEqual([d, true]);
  }
});
