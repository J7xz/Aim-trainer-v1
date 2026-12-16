export const BREAK_SECONDS = 3;

/** The spray warm-up: six rounds, the last one the ready check. */
export const WARMUP_STEPS = Object.freeze([
  { roundId: 'settle', label: 'Settle' },
  { roundId: 'spray1', label: 'Spray 1' },
  { roundId: 'spray2', label: 'Spray 2' },
  { roundId: 'spray3', label: 'Spray 3' },
  { roundId: 'switch', label: 'Spray switch' },
  { roundId: 'spray3', label: 'Ready check' },
]);
const READY = WARMUP_STEPS.length - 1;

export function createSprayWarmup() {
  const results = [];
  let retrying = false;
  return {
    current: () => (retrying ? WARMUP_STEPS[READY] : WARMUP_STEPS[results.length] ?? null),
    isFinished: () => !retrying && results.length >= WARMUP_STEPS.length,
    finish(result) {
      if (results.length >= WARMUP_STEPS.length) throw new Error('Warm-up already finished');
      results.push(result);
    },
    /** The first ready check's score: the one saved to history. */
    readyScore: () => results[READY]?.score ?? null,
    startRetry() {
      if (results.length < WARMUP_STEPS.length) throw new Error('Warm-up not finished');
      retrying = true;
    },
    /** Ends a "one more?" ready check; returns its score, which is judged but not saved. */
    finishRetry(result) {
      retrying = false;
      return result.score;
    },
    rows: () => results.map((r, i) => ({ label: WARMUP_STEPS[i].label, display: r.display, detail: r.detail })),
  };
}
