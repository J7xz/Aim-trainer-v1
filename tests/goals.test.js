import { test, expect } from 'vitest';
import { runBot } from './bots.js';
import { stagesOfDrill, DRILL_ORDER } from '../src/stages/stages.js';
import { starsFor } from '../src/core/progress.js';

const stars = (r) => starsFor(r.score, r.goals);

test('perfect bot gets 3★ on every stage', () => {
  for (let n = 1; n <= 30; n++) expect([n, stars(runBot(n, 'perfect', 1))]).toEqual([n, 3]);
});

test('sloppy bot gets ≥1★ on stage 1 and on the first two stages of every drill', () => {
  for (let n = 1; n <= 8; n++) expect([n, stars(runBot(n, 'sloppy', 1)) >= 1]).toEqual([n, true]);
});

test("sloppy bot gets ≤2★ on each drill's last stage", () => {
  for (const d of DRILL_ORDER) {
    const ns = stagesOfDrill(d);
    const last = ns[ns.length - 1];
    expect([last, stars(runBot(last, 'sloppy', 1)) <= 2]).toEqual([last, true]);
  }
});

test('sloppy results hold across seeds on the first stages', () => {
  for (const seed of [2, 3]) for (let n = 1; n <= 4; n++) expect([seed, n, stars(runBot(n, 'sloppy', seed)) >= 1]).toEqual([seed, n, true]);
});
