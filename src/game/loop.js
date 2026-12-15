const MAX_DT = 0.1;

/** Frame gap in ms to seconds, clamped so a hidden tab or a hitch never jumps the drill forward. */
export function clampDt(ms) {
  if (!(ms > 0)) return 0;
  return Math.min(ms / 1000, MAX_DT);
}

export function createLoop(step) {
  let id = 0;
  let last = 0;
  function frame(now) {
    const dt = last ? clampDt(now - last) : 0;
    last = now;
    step(dt);
    id = requestAnimationFrame(frame);
  }
  return {
    start() { if (!id) { last = 0; id = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(id); id = 0; },
  };
}
