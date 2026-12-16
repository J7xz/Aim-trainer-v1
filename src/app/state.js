export const INITIAL = Object.freeze({ screen: 'home', stage: null, warmup: false, kind: 'stage' });

const SPRAY_RUN = Object.freeze({ screen: 'countdown', stage: null, kind: 'spray' });

/**
 * Pure screen state machine. Unknown or inapplicable events return the same state object.
 * `kind` is 'stage' for the 30-stage ladder and 'spray' for the spray warm-up and spray practice.
 */
export function reduce(state, event) {
  const { screen } = state;
  switch (event.type) {
    case 'startStage':
      return screen === 'home' || screen === 'results'
        ? { screen: 'countdown', stage: event.stage, warmup: false, kind: 'stage' } : state;
    case 'startWarmup':
      return screen === 'home' || screen === 'warmupSummary' ? { ...SPRAY_RUN, warmup: true } : state;
    case 'startSpray':
      return screen === 'home' || screen === 'sprayResults' ? { ...SPRAY_RUN, warmup: false } : state;
    case 'retryReady':
      return screen === 'warmupSummary' ? { ...SPRAY_RUN, warmup: true } : state;
    case 'countdownDone':
      return screen === 'countdown' ? { ...state, screen: 'drill' } : state;
    case 'lockLost':
      return screen === 'countdown' || screen === 'drill' ? { ...state, screen: 'paused' } : state;
    case 'resume':
    case 'restart':
      return screen === 'paused' ? { ...state, screen: 'countdown' } : state;
    case 'quit':
      return screen === 'paused' ? INITIAL : state;
    case 'drillDone':
      if (screen !== 'drill') return state;
      if (state.warmup) return { ...state, screen: 'warmupBreak' };
      return { ...state, screen: state.kind === 'spray' ? 'sprayResults' : 'results' };
    case 'breakDone':
      if (screen !== 'warmupBreak') return state;
      return event.nextStage
        ? { ...state, screen: 'countdown', stage: typeof event.nextStage === 'number' ? event.nextStage : state.stage }
        : { ...state, screen: 'warmupSummary' };
    case 'openCalibration':
      return screen === 'home' ? { ...INITIAL, screen: 'calibration' } : state;
    case 'closeCalibration':
      return screen === 'calibration' ? INITIAL : state;
    case 'home':
      return screen === 'results' || screen === 'warmupSummary' || screen === 'sprayResults' ? INITIAL : state;
    default:
      return state;
  }
}

/**
 * What the fire button does on this screen: 'trigger' holds the spray gun's trigger (also during the
 * countdown, so a press held through GO fires at once), 'click' shoots in a stage drill, null ignores it.
 */
export function fireAction(screen, kind) {
  if (kind === 'spray') return screen === 'countdown' || screen === 'drill' ? 'trigger' : null;
  return screen === 'drill' ? 'click' : null;
}
