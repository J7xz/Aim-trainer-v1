import { createStrafeTrack } from './strafeTrack.js';
import { createFlick } from './flick.js';
import { createSwitch } from './switch.js';
import { createMicro } from './micro.js';

export { DURATION, EYE } from './base.js';

export const DRILLS = [
  { id: 'strafe', name: 'Strafe Track' },
  { id: 'flick', name: 'Flick' },
  { id: 'switch', name: 'Switch' },
  { id: 'micro', name: 'Micro' },
];

const FACTORIES = { strafe: createStrafeTrack, flick: createFlick, switch: createSwitch, micro: createMicro };

export function createDrill(id, difficulty, rng) {
  const make = FACTORIES[id];
  if (!make) throw new Error(`Unknown drill: ${id}`);
  return make(difficulty, rng);
}

export const drillName = (id) => DRILLS.find((d) => d.id === id)?.name ?? id;
