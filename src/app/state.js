export const INITIAL = Object.freeze({ screen: 'home', drillId: null, warmup: false });

/** Pure screen state machine. Unknown or inapplicable events return the same state object. */
export function reduce(state, event) {
  const { screen } = state;
  switch (event.type) {
    case 'startDrill':
      return screen === 'home' || screen === 'results'
        ? { screen: 'countdown', drillId: event.drillId, warmup: false } : state;
    case 'startWarmup':
      return screen === 'home' || screen === 'warmupSummary'
        ? { screen: 'countdown', drillId: 'strafe', warmup: true } : state;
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
      return screen === 'drill' ? { ...state, screen: state.warmup ? 'warmupBreak' : 'results' } : state;
    case 'breakDone':
      if (screen !== 'warmupBreak') return state;
      return event.nextDrillId
        ? { screen: 'countdown', drillId: event.nextDrillId, warmup: true }
        : { ...state, screen: 'warmupSummary' };
    case 'openCalibration':
      return screen === 'home' ? { ...INITIAL, screen: 'calibration' } : state;
    case 'closeCalibration':
      return screen === 'calibration' ? INITIAL : state;
    case 'home':
      return screen === 'results' || screen === 'warmupSummary' ? INITIAL : state;
    default:
      return state;
  }
}
