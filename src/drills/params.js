// Starting values per difficulty. Tune by playtesting: Easy winnable by a newcomer, Hard a challenge for a regular.
const BODY_HEIGHT = 1.8;

const TABLE = {
  strafe: {
    common: { distance: 12, halfWidth: 4, height: BODY_HEIGHT, slideMult: 1.8, slideDuration: 0.4, slideHeight: 1.0, jumpVy: 4.5, gravity: 12 },
    easy: { speed: 2.5, reverseInterval: [1.2, 2.0], jumpChance: 0, slideChance: 0.1 },
    medium: { speed: 4.0, reverseInterval: [0.6, 1.4], jumpChance: 0.15, slideChance: 0.15 },
    hard: { speed: 5.5, reverseInterval: [0.3, 1.0], jumpChance: 0.25, slideChance: 0.2 },
  },
  flick: {
    common: { height: BODY_HEIGHT, outsideYaw: [45, 70] },
    easy: { yawSpread: 30, pitchSpread: 12, outsideViewChance: 0, distance: [10, 15] },
    medium: { yawSpread: 35, pitchSpread: 15, outsideViewChance: 0, distance: [10, 18] },
    hard: { yawSpread: 35, pitchSpread: 15, outsideViewChance: 0.2, distance: [12, 20] },
  },
  switch: {
    common: { height: BODY_HEIGHT, count: 3, distance: [10, 18], interval: [0.6, 1.4] },
    easy: { speed: 0.5, killTime: 0.6, yawSpread: 30 },
    medium: { speed: 1.0, killTime: 0.45, yawSpread: 35 },
    hard: { speed: 1.6, killTime: 0.3, yawSpread: 40 },
  },
  micro: {
    common: { distance: 10, eyeHeight: 1.6, halfExtent: [0.6, 0.4, 0] },
    easy: { radius: 0.15, speed: 0.3, interval: [0.6, 1.0] },
    medium: { radius: 0.11, speed: 0.5, interval: [0.4, 0.8] },
    hard: { radius: 0.08, speed: 0.8, interval: [0.3, 0.6] },
  },
};

export function getParams(drillId, difficulty) {
  const d = TABLE[drillId];
  if (!d || !d[difficulty]) throw new Error(`Unknown drill/difficulty: ${drillId}/${difficulty}`);
  return { ...d.common, ...d[difficulty] };
}
