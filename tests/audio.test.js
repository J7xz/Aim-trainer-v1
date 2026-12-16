import { test, expect } from 'vitest';
import { createAudio } from '../src/game/audio.js';

const NAMES = ['hit', 'kill', 'miss', 'tick', 'beep', 'go', 'star', 'rankup', 'shot', 'reload'];

function fakeCtor() {
  const log = { oscillators: 0, gains: [], sources: 0, resumed: 0 };
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 48000; this.destination = node(); this.state = 'suspended'; }
    createOscillator() { log.oscillators++; return { ...node(), type: 'sine', frequency: param(440), start() {}, stop() {} }; }
    createGain() { const g = { ...node(), gain: param(1) }; log.gains.push(g); return g; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { log.sources++; return { ...node(), buffer: null, start() {}, stop() {} }; }
    createBiquadFilter() { return { ...node(), type: 'lowpass', frequency: param(1000) }; }
    resume() { log.resumed++; this.state = 'running'; return Promise.resolve(); }
  }
  return { Ctx, log };
}

const exercise = (a) => {
  a.resume(); a.setVolume(0.5); a.setMuted(true); a.setMuted(false);
  for (const n of NAMES) a.play(n);
  a.play('nope');
};

test('missing AudioContext: every method is a silent no-op', () => {
  expect(() => exercise(createAudio(undefined))).not.toThrow();
});

test('AudioContext that throws on construction: silent no-op', () => {
  expect(() => exercise(createAudio(class { constructor() { throw new Error('blocked'); } }))).not.toThrow();
});

test('play hit creates an oscillator', () => {
  const { Ctx, log } = fakeCtor();
  const a = createAudio(Ctx);
  const before = log.oscillators;
  a.play('hit');
  expect(log.oscillators).toBeGreaterThan(before);
});

test('every named sound plays without error; kill uses noise', () => {
  const { Ctx, log } = fakeCtor();
  const a = createAudio(Ctx);
  for (const n of NAMES) expect(() => a.play(n)).not.toThrow();
  expect(log.sources).toBeGreaterThan(0);
});

test('mute sets the master gain to 0; volume applies when not muted', () => {
  const { Ctx, log } = fakeCtor();
  const a = createAudio(Ctx);
  const master = log.gains[0];
  a.setVolume(0.3);
  expect(master.gain.value).toBeCloseTo(0.3, 6);
  a.setMuted(true);
  expect(master.gain.value).toBe(0);
  a.setVolume(0.8);
  expect(master.gain.value).toBe(0);
  a.setMuted(false);
  expect(master.gain.value).toBeCloseTo(0.8, 6);
});

test('unknown name is a no-op', () => {
  const { Ctx, log } = fakeCtor();
  const a = createAudio(Ctx);
  const o = log.oscillators, g = log.gains.length;
  a.play('explode');
  expect([log.oscillators, log.gains.length]).toEqual([o, g]);
});

test('resume asks the context to resume (needed after the first click)', () => {
  const { Ctx, log } = fakeCtor();
  createAudio(Ctx).resume();
  expect(log.resumed).toBe(1);
});

test('shot and reload make sound', () => {
  for (const n of ['shot', 'reload']) {
    const { Ctx, log } = fakeCtor();
    const a = createAudio(Ctx);
    const before = log.oscillators + log.sources;
    a.play(n);
    expect(log.oscillators + log.sources, n).toBeGreaterThan(before);
  }
});
