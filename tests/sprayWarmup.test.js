import { test, expect } from 'vitest';
import { createSprayWarmup, WARMUP_STEPS, BREAK_SECONDS } from '../src/app/sprayWarmup.js';

const res = (score) => ({ score, display: `${score}%`, detail: 'Accuracy 50% · 10 hits' });

test('six steps, last is the ready check on Spray 3', () => {
  expect(WARMUP_STEPS.map((s) => s.roundId)).toEqual(['settle', 'spray1', 'spray2', 'spray3', 'switch', 'spray3']);
  expect(WARMUP_STEPS[5].label).toBe('Ready check');
  expect(BREAK_SECONDS).toBe(3);
});

test('walks the steps and records the ready score', () => {
  const w = createSprayWarmup();
  [90, 80, 70, 60, 50].forEach((s) => w.finish(res(s)));
  expect(w.current().label).toBe('Ready check');
  w.finish(res(58));
  expect(w.isFinished()).toBe(true);
  expect(w.current()).toBe(null);
  expect(w.readyScore()).toBe(58);
  expect(w.rows().map((r) => r.label)).toEqual(WARMUP_STEPS.map((s) => s.label));
  expect(w.rows()[0]).toEqual({ label: 'Settle', display: '90%', detail: 'Accuracy 50% · 10 hits' });
  expect(() => w.finish(res(1))).toThrow();
});

test('retry ready keeps the first ready score', () => {
  const w = createSprayWarmup();
  [1, 2, 3, 4, 5, 58].forEach((s) => w.finish(res(s)));
  w.startRetry();
  expect(w.current()).toEqual(WARMUP_STEPS[5]);
  expect(w.finishRetry(res(70))).toBe(70);
  expect(w.readyScore()).toBe(58);
  expect(w.current()).toBe(null);
});
