// Generated sound effects: oscillator and noise envelopes through one master gain. No audio files.

const NOOP = { resume() {}, play() {}, setVolume() {}, setMuted() {} };

export function createAudio(AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
  if (!AudioCtor) return NOOP;
  let ctx;
  try { ctx = new AudioCtor(); } catch { return NOOP; }

  const master = ctx.createGain();
  master.connect(ctx.destination);
  let volume = 0.6;
  let muted = false;
  const applyGain = () => { master.gain.value = muted ? 0 : volume; };
  applyGain();

  let noiseBuffer = null;
  function noise() {
    if (!noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.2);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  /** One tone: frequency glides from f0 to f1, volume decays to silence over `dur` seconds. */
  function tone(f0, f1, dur, { type = 'sine', level = 0.4, delay = 0 } = {}) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(level, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function burst(dur, level, cutoff) {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    const env = ctx.createGain();
    env.gain.setValueAtTime(level, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  const arpeggio = (notes, step, dur, level) => notes.forEach((f, i) => tone(f, f, dur, { type: 'triangle', level, delay: i * step }));

  const SOUNDS = {
    hit: () => tone(880, 1320, 0.09, { type: 'triangle', level: 0.35 }),
    kill: () => { tone(330, 660, 0.12, { type: 'square', level: 0.18 }); burst(0.18, 0.25, 2400); },
    miss: () => tone(140, 110, 0.12, { type: 'sine', level: 0.45 }),
    tick: () => tone(2000, 2000, 0.02, { type: 'square', level: 0.03 }),
    beep: () => tone(600, 600, 0.12, { type: 'sine', level: 0.3 }),
    go: () => tone(900, 900, 0.22, { type: 'sine', level: 0.35 }),
    star: () => arpeggio([660, 880, 1320], 0.07, 0.12, 0.25),
    rankup: () => arpeggio([523, 659, 784, 1047, 1319], 0.11, 0.25, 0.25),
    // Quiet and short: the SMG fires 14 of these a second.
    shot: () => { burst(0.05, 0.16, 1700); tone(150, 60, 0.05, { type: 'sine', level: 0.16 }); },
    reload: () => { tone(1400, 1400, 0.025, { type: 'square', level: 0.06 }); tone(900, 900, 0.03, { type: 'square', level: 0.06, delay: 0.14 }); },
  };

  return {
    /** Browsers start audio suspended until a user gesture; call this from a click. */
    resume() { try { ctx.resume?.(); } catch { /* ignore */ } },
    play(name) {
      const s = SOUNDS[name];
      if (!s || muted) return;
      try { s(); } catch { /* a failed sound is never worth breaking the game */ }
    },
    setVolume(v) { volume = Math.min(1, Math.max(0, v)); applyGain(); },
    setMuted(b) { muted = !!b; applyGain(); },
  };
}
