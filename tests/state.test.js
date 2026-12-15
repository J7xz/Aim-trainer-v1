import { test, expect } from 'vitest';
import { reduce, INITIAL } from '../src/app/state.js';

const st = (screen, o = {}) => ({ screen, drillId: 'strafe', warmup: false, ...o });

test('initial state is home', () => {
  expect(INITIAL).toEqual({ screen: 'home', drillId: null, warmup: false });
});
test('startDrill goes to countdown with that drill', () => {
  expect(reduce(INITIAL, { type: 'startDrill', drillId: 'flick' })).toEqual({ screen: 'countdown', drillId: 'flick', warmup: false });
});
test('startWarmup starts at strafe in warm-up mode', () => {
  expect(reduce(INITIAL, { type: 'startWarmup' })).toEqual({ screen: 'countdown', drillId: 'strafe', warmup: true });
});
test('countdownDone goes to drill', () => {
  expect(reduce(st('countdown'), { type: 'countdownDone' }).screen).toBe('drill');
});
test('lock lost during drill pauses', () => {
  expect(reduce(st('drill'), { type: 'lockLost' }).screen).toBe('paused');
});
test('lock lost during countdown pauses', () => {
  expect(reduce(st('countdown'), { type: 'lockLost' }).screen).toBe('paused');
});
test('lock lost on other screens is ignored', () => {
  for (const s of ['home', 'results', 'calibration', 'warmupBreak', 'warmupSummary', 'paused']) {
    expect(reduce(st(s), { type: 'lockLost' }).screen).toBe(s);
  }
});
test('warm-up drill done goes to break, last break goes to summary', () => {
  expect(reduce(st('drill', { warmup: true }), { type: 'drillDone' }).screen).toBe('warmupBreak');
  expect(reduce(st('warmupBreak', { warmup: true }), { type: 'breakDone', nextDrillId: 'flick' }))
    .toEqual({ screen: 'countdown', drillId: 'flick', warmup: true });
  expect(reduce(st('warmupBreak', { warmup: true }), { type: 'breakDone', nextDrillId: null }).screen).toBe('warmupSummary');
});
test('normal drill done goes to results', () => {
  expect(reduce(st('drill'), { type: 'drillDone' }).screen).toBe('results');
});
test('resume goes through countdown, drill kept', () => {
  expect(reduce(st('paused', { drillId: 'micro' }), { type: 'resume' })).toEqual({ screen: 'countdown', drillId: 'micro', warmup: false });
});
test('restart goes to countdown', () => {
  expect(reduce(st('paused'), { type: 'restart' }).screen).toBe('countdown');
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
