// Anchor values per drill. Stages interpolate between them (see src/stages/stages.js).
// easy/medium/hard are the v1 values; gentle sits below easy and extreme above hard.
const BODY_HEIGHT = 1.8;

const TABLE = {
  strafe: {
    common: { distance: 12, halfWidth: 4, height: BODY_HEIGHT, slideMult: 1.8, slideDuration: 0.4, slideHeight: 1.0, jumpVy: 4.5, gravity: 12 },
    gentle: { speed: 1.8, reverseInterval: [1.6, 2.4], jumpChance: 0, slideChance: 0 },
    easy: { speed: 2.5, reverseInterval: [1.2, 2.0], jumpChance: 0, slideChance: 0.1 },
    medium: { speed: 4.0, reverseInterval: [0.6, 1.4], jumpChance: 0.15, slideChance: 0.15 },
    hard: { speed: 5.5, reverseInterval: [0.3, 1.0], jumpChance: 0.25, slideChance: 0.2 },
    extreme: { speed: 6.5, reverseInterval: [0.25, 0.8], jumpChance: 0.3, slideChance: 0.25 },
  },
  flick: {
    common: { height: BODY_HEIGHT, outsideYaw: [45, 70] },
    gentle: { yawSpread: 20, pitchSpread: 8, outsideViewChance: 0, distance: [8, 12], radius: 0.45 },
    easy: { yawSpread: 30, pitchSpread: 12, outsideViewChance: 0, distance: [10, 15], radius: 0.4 },
    medium: { yawSpread: 35, pitchSpread: 15, outsideViewChance: 0, distance: [10, 18], radius: 0.35 },
    hard: { yawSpread: 35, pitchSpread: 15, outsideViewChance: 0.2, distance: [12, 20], radius: 0.3 },
    extreme: { yawSpread: 40, pitchSpread: 15, outsideViewChance: 0.3, distance: [14, 22], radius: 0.25 },
  },
  switch: {
    common: { height: BODY_HEIGHT, count: 3, distance: [10, 18], interval: [0.6, 1.4] },
    gentle: { speed: 0.3, killTime: 0.75, yawSpread: 25 },
    easy: { speed: 0.5, killTime: 0.6, yawSpread: 30 },
    medium: { speed: 1.0, killTime: 0.45, yawSpread: 35 },
    hard: { speed: 1.6, killTime: 0.3, yawSpread: 40 },
    extreme: { speed: 2.0, killTime: 0.25, yawSpread: 45 },
  },
  micro: {
    common: { distance: 10, eyeHeight: 1.6, halfExtent: [0.6, 0.4, 0] },
    gentle: { radius: 0.2, speed: 0.2, interval: [0.8, 1.2] },
    easy: { radius: 0.15, speed: 0.3, interval: [0.6, 1.0] },
    medium: { radius: 0.11, speed: 0.5, interval: [0.4, 0.8] },
    hard: { radius: 0.08, speed: 0.8, interval: [0.3, 0.6] },
    extreme: { radius: 0.07, speed: 1.0, interval: [0.25, 0.5] },
  },
};

export const ANCHORS = ['gentle', 'easy', 'medium', 'hard', 'extreme'];

export function getParams(drillId, anchor) {
  const d = TABLE[drillId];
  if (!d || !d[anchor]) throw new Error(`Unknown drill/anchor: ${drillId}/${anchor}`);
  return { ...d.common, ...d[anchor] };
}
