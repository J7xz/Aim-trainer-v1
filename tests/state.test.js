import { test, expect } from 'vitest';
import { reduce, INITIAL, fireAction } from '../src/app/state.js';

const st = (screen, o = {}) => ({ screen, stage: 1, warmup: false, kind: 'stage', ...o });

test('initial state is home', () => {
  expect(INITIAL).toEqual({ screen: 'home', stage: null, warmup: false, kind: 'stage' });
});
test('startStage goes to countdown with that stage', () => {
  expect(reduce(INITIAL, { type: 'startStage', stage: 6 })).toEqual({ screen: 'countdown', stage: 6, warmup: false, kind: 'stage' });
});
test('startStage from results goes to the new stage', () => {
  expect(reduce(st('results', { stage: 3 }), { type: 'startStage', stage: 4 })).toEqual({ screen: 'countdown', stage: 4, warmup: false, kind: 'stage' });
});
test('startWarmup starts the spray warm-up', () => {
  expect(reduce(INITIAL, { type: 'startWarmup' })).toEqual({ screen: 'countdown', stage: null, warmup: true, kind: 'spray' });
  expect(reduce(st('warmupSummary', { warmup: true, kind: 'spray' }), { type: 'startWarmup' }).screen).toBe('countdown');
});
test('countdownDone goes to drill', () => {
  expect(reduce(st('countdown'), { type: 'countdownDone' }).screen).toBe('drill');
});
test('lock lost during drill or countdown pauses', () => {
  expect(reduce(st('drill'), { type: 'lockLost' }).screen).toBe('paused');
  expect(reduce(st('countdown'), { type: 'lockLost' }).screen).toBe('paused');
});
test('lock lost on other screens is ignored', () => {
  for (const s of ['home', 'results', 'calibration', 'warmupBreak', 'warmupSummary', 'paused']) {
    expect(reduce(st(s), { type: 'lockLost' }).screen).toBe(s);
  }
});
test('warm-up drill done goes to break; breakDone moves on or ends', () => {
  expect(reduce(st('drill', { warmup: true }), { type: 'drillDone' }).screen).toBe('warmupBreak');
  expect(reduce(st('warmupBreak', { warmup: true }), { type: 'breakDone', nextStage: 7 }))
    .toEqual({ screen: 'countdown', stage: 7, warmup: true, kind: 'stage' });
  expect(reduce(st('warmupBreak', { warmup: true }), { type: 'breakDone', nextStage: null }).screen).toBe('warmupSummary');
});
test('normal drill done goes to results', () => {
  expect(reduce(st('drill'), { type: 'drillDone' }).screen).toBe('results');
});
test('resume and restart go through countdown, stage kept', () => {
  expect(reduce(st('paused', { stage: 9 }), { type: 'resume' })).toEqual({ screen: 'countdown', stage: 9, warmup: false, kind: 'stage' });
  expect(reduce(st('paused', { stage: 9 }), { type: 'restart' }).screen).toBe('countdown');
});
test('quit from pause goes home and leaves warm-up', () => {
  expect(reduce(st('paused', { warmup: true }), { type: 'quit' })).toEqual(INITIAL);
});
test('calibration opens and closes from home', () => {
  const c = reduce(INITIAL, { type: 'openCalibration' });
  expect(c.screen).toBe('calibration');
  expect(reduce(c, { type: 'closeCalibration' }).screen).toBe('home');
});
test('home from results or summary', () => {
  expect(reduce(st('results'), { type: 'home' })).toEqual(INITIAL);
  expect(reduce(st('warmupSummary', { warmup: true }), { type: 'home' })).toEqual(INITIAL);
});
test('events that do not apply leave state unchanged', () => {
  const s = st('home');
  expect(reduce(s, { type: 'countdownDone' })).toBe(s);
  expect(reduce(st('drill'), { type: 'resume' }).screen).toBe('drill');
});

test('startSpray runs one spray round and ends on sprayResults', () => {
  let s = reduce(INITIAL, { type: 'startSpray' });
  expect(s).toEqual({ screen: 'countdown', stage: null, warmup: false, kind: 'spray' });
  s = reduce(reduce(s, { type: 'countdownDone' }), { type: 'drillDone' });
  expect(s.screen).toBe('sprayResults');
  expect(reduce(s, { type: 'startSpray' }).screen).toBe('countdown');
  expect(reduce(s, { type: 'home' })).toEqual(INITIAL);
});
test('spray warm-up: break keeps the spray kind and ends on the summary', () => {
  const brk = { screen: 'warmupBreak', stage: null, warmup: true, kind: 'spray' };
  expect(reduce(brk, { type: 'breakDone', nextStage: true })).toEqual({ screen: 'countdown', stage: null, warmup: true, kind: 'spray' });
  expect(reduce(brk, { type: 'breakDone', nextStage: false }).screen).toBe('warmupSummary');
});
test('retryReady from the summary runs one more warm-up round', () => {
  const sum = { screen: 'warmupSummary', stage: null, warmup: true, kind: 'spray' };
  expect(reduce(sum, { type: 'retryReady' })).toEqual({ screen: 'countdown', stage: null, warmup: true, kind: 'spray' });
  expect(reduce(INITIAL, { type: 'retryReady' })).toBe(INITIAL);
});
test('fire button: spray holds the trigger from the countdown on; stage drills only click in the drill', () => {
  expect(fireAction('countdown', 'spray')).toBe('trigger');
  expect(fireAction('drill', 'spray')).toBe('trigger');
  expect(fireAction('drill', 'stage')).toBe('click');
  expect(fireAction('countdown', 'stage')).toBe(null);
  for (const s of ['home', 'paused', 'results', 'warmupBreak', 'warmupSummary', 'sprayResults']) expect(fireAction(s, 'spray')).toBe(null);
});
