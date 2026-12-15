import { test, expect } from 'vitest';
import { getStage, stagesOfDrill, practiceStage, DRILL_ORDER } from '../src/stages/stages.js';
import { getParams } from '../src/drills/params.js';

const fresh = () => Array.from({ length: 30 }, () => ({ bestScore: null, stars: 0 }));

test('30 stages cycle drills from strafe', () => {
  expect(DRILL_ORDER).toEqual(['strafe', 'flick', 'switch', 'micro']);
  expect([1, 2, 3, 4, 5, 30].map((n) => getStage(n).drillId)).toEqual(['strafe', 'flick', 'switch', 'micro', 'strafe', 'flick']);
});

test('stage counts per drill', () => {
  expect(stagesOfDrill('strafe')).toEqual([1, 5, 9, 13, 17, 21, 25, 29]);
  expect(stagesOfDrill('flick')).toHaveLength(8);
  expect(stagesOfDrill('switch')).toHaveLength(7);
  expect(stagesOfDrill('micro')).toHaveLength(7);
});

test('t runs 0..1 across a drill', () => {
  expect(getStage(1).t).toBe(0);
  expect(getStage(29).t).toBe(1);
  expect(getStage(27).t).toBe(1);
});

test('first stage of a drill is gentler than v1 easy, last harder than v1 hard', () => {
  expect(getStage(1).params.speed).toBeLessThan(getParams('strafe', 'easy').speed);
  expect(getStage(29).params.speed).toBeGreaterThan(getParams('strafe', 'hard').speed);
  expect(getStage(2).params.radius).toBeGreaterThan(getParams('flick', 'easy').radius);
  expect(getStage(30).params.radius).toBeLessThan(getParams('flick', 'hard').radius);
  expect(getStage(3).params.killTime).toBeGreaterThan(getParams('switch', 'easy').killTime);
  expect(getStage(27).params.killTime).toBeLessThan(getParams('switch', 'hard').killTime);
  expect(getStage(28).params.radius).toBeLessThan(getParams('micro', 'hard').radius);
});

test('ranges interpolate element-wise', () => {
  const r = getStage(1).params.reverseInterval;
  expect(r).toEqual(getParams('strafe', 'gentle').reverseInterval);
  const mid = getStage(13).params.reverseInterval;
  expect(mid[0]).toBeLessThan(r[0]);
  expect(mid[0]).toBeLessThan(mid[1]);
});

test('difficulty never eases within a drill', () => {
  const check = (drill, field, dir) => {
    const ns = stagesOfDrill(drill);
    for (let i = 1; i < ns.length; i++) {
      const a = getStage(ns[i - 1]).params[field], b = getStage(ns[i]).params[field];
      if (dir > 0) expect(b).toBeGreaterThanOrEqual(a); else expect(b).toBeLessThanOrEqual(a);
    }
  };
  check('strafe', 'speed', 1); check('flick', 'radius', -1); check('switch', 'killTime', -1);
  check('switch', 'speed', 1); check('micro', 'radius', -1); check('micro', 'speed', 1);
});

test('goals are ordered, never decrease within a drill, and rise at most 25% per step', () => {
  for (const drill of DRILL_ORDER) {
    const ns = stagesOfDrill(drill);
    ns.forEach((n, i) => {
      const g = getStage(n).goals;
      expect(g[0]).toBeLessThan(g[1]);
      expect(g[1]).toBeLessThan(g[2]);
      if (i > 0) {
        const p = getStage(ns[i - 1]).goals;
        for (let j = 0; j < 3; j++) {
          expect(g[j]).toBeGreaterThanOrEqual(p[j]);
          expect(g[j]).toBeLessThanOrEqual(p[j] * 1.25 + 1e-9);
        }
      }
    });
  }
});

test('goal rounding: percent drills integers, flick to 100', () => {
  expect(getStage(5).goals.every(Number.isInteger)).toBe(true);
  expect(getStage(6).goals.every((g) => g % 100 === 0)).toBe(true);
});

test('twists appear from their t', () => {
  expect(getStage(13).params.figures).toBe(1);
  expect(getStage(17).params.figures).toBe(2);
  expect(getStage(10).params.shrink).toBe(false);
  expect(getStage(14).params.shrink).toBe(true);
  expect(getStage(11).params.count).toBe(3);
  expect(getStage(15).params.count).toBe(4);
  expect(getStage(19).params.strafing).toBe(false);
  expect(getStage(23).params.strafing).toBe(true);
  expect(getStage(12).params.depthDrift).toBe(false);
  expect(getStage(16).params.depthDrift).toBe(true);
});

test('practiceStage falls back to the drill first stage', () => {
  expect(DRILL_ORDER.map((d) => practiceStage(d, fresh()))).toEqual([1, 2, 3, 4]);
});

test('practiceStage picks the highest unlocked stage of the drill', () => {
  const p = fresh();
  for (let i = 0; i < 8; i++) p[i].stars = 1; // stages 1..9 unlocked
  expect(practiceStage('strafe', p)).toBe(9);
  expect(practiceStage('flick', p)).toBe(6);
});

test('getStage rejects out-of-range stages', () => {
  expect(() => getStage(0)).toThrow();
  expect(() => getStage(31)).toThrow();
});
