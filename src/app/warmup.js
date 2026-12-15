export const WARMUP_ORDER = ['strafe', 'flick', 'switch', 'micro'];
export const BREAK_SECONDS = 3;

export function createWarmup() {
  const results = [];
  return {
    current: () => WARMUP_ORDER[results.length] ?? null,
    isFinished: () => results.length >= WARMUP_ORDER.length,
    finish(result, best) {
      if (results.length >= WARMUP_ORDER.length) throw new Error('Warm-up already finished');
      results.push({
        drillId: WARMUP_ORDER[results.length],
        score: result.score,
        display: result.display,
        best: best.best,
        isNewBest: best.isNewBest,
      });
    },
    summary: () => results.map((r) => ({ ...r })),
  };
}
