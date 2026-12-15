import { getStage } from '../stages/stages.js';

export const BREAK_SECONDS = 3;

/** Runs the given stages in order (one per drill: Strafe, Flick, Switch, Micro). */
export function createWarmup(stages) {
  const results = [];
  return {
    current: () => stages[results.length] ?? null,
    isFinished: () => results.length >= stages.length,
    /** @param record the recordStageRun result for this run */
    finish(result, record) {
      if (results.length >= stages.length) throw new Error('Warm-up already finished');
      const stage = stages[results.length];
      results.push({
        stage,
        drillId: getStage(stage).drillId,
        score: result.score,
        display: result.display,
        stars: record.runStars ?? record.stars,
        bestScore: record.bestScore,
      });
    },
    summary: () => results.map((r) => ({ ...r })),
  };
}
