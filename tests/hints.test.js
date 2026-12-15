import { test, expect } from 'vitest';
import { hintFor } from '../src/drills/hints.js';

const strafe = (o) => ({ onTime: 20, elapsed: 45, offAfterReverse: 0, offAfterJumpSlide: 0, offOther: 25, windowTime: 10, ...o });
const flick = (o) => ({ hits: 20, misses: 2, accuracy: 0.9, avgTime: 0.5, overshoots: 1, undershoots: 1, ...o });

test('strafe: reversal hint when off-target rate inside the window is ≥1.5× the rate outside', () => {
  // inside: 8 off of 10 s window (0.8); outside: 17 off of 35 s (0.49) → 1.6×
  expect(hintFor('strafe', strafe({ offAfterReverse: 8, offOther: 17, windowTime: 10 }))).toBe('You lose it mostly right after it changes direction.');
});
test('strafe: no reversal hint when off time is spread evenly on a busy stage', () => {
  // windowTime 27 of 45, offAfterReverse 12 of 20 off: inside 12/27 = 0.44, outside 8/18 = 0.44
  const h = hintFor('strafe', strafe({ onTime: 25, offAfterReverse: 12, offOther: 8, windowTime: 27 }));
  expect(h).not.toBe('You lose it mostly right after it changes direction.');
});
test('strafe: jump/slide hint', () => {
  expect(hintFor('strafe', strafe({ offAfterJumpSlide: 11, offOther: 14 }))).toBe('Jumps and slides throw you off. Watch its feet, not just its body.');
});
test('strafe: low score hint', () => {
  expect(hintFor('strafe', strafe({ onTime: 10, offOther: 35 }))).toBe('Try replaying an earlier stage and focus on staying smooth.');
});
test('strafe: solid', () => {
  expect(hintFor('strafe', strafe({ onTime: 30, offOther: 15 }))).toBe('Solid tracking. Push on to the next stage.');
});
test('strafe: zero off time gives solid, no division by zero', () => {
  expect(hintFor('strafe', strafe({ onTime: 45, offOther: 0 }))).toBe('Solid tracking. Push on to the next stage.');
});

test('flick: overshoot', () => {
  expect(hintFor('flick', flick({ misses: 5, overshoots: 4, undershoots: 1, accuracy: 0.8 }))).toBe('Your flicks overshoot. Try slowing down near the target.');
});
test('flick: undershoot', () => {
  expect(hintFor('flick', flick({ misses: 5, overshoots: 1, undershoots: 4, accuracy: 0.8 }))).toBe('Your flicks stop short. Commit to the full movement.');
});
test('flick: slow', () => {
  expect(hintFor('flick', flick({ avgTime: 1.0 }))).toBe("You're accurate but slow. Try to move as soon as it appears.");
});
test('flick: low accuracy', () => {
  expect(hintFor('flick', flick({ misses: 2, accuracy: 0.6 }))).toBe('Lots of misses. Aim for clean hits before speed.');
});
test('flick: sharp', () => {
  expect(hintFor('flick', flick({}))).toBe('Sharp flicking.');
});
test('flick: zero misses never triggers over/undershoot', () => {
  expect(hintFor('flick', flick({ misses: 0, overshoots: 0, undershoots: 0, accuracy: 1 }))).toBe('Sharp flicking.');
});
test('flick: no hits at all', () => {
  expect(hintFor('flick', flick({ hits: 0, misses: 0, accuracy: 0, avgTime: 0, overshoots: 0, undershoots: 0 })))
    .toBe('Move onto the target and click to hit it.');
});

test('switch: switching slow', () => {
  expect(hintFor('switch', { kills: 20, switchTime: 30, onTime: 15 })).toBe('Most time goes to moving between targets. Snap to the next one faster.');
});
test('switch: finishing slow', () => {
  expect(hintFor('switch', { kills: 20, switchTime: 10, onTime: 35 })).toBe('Finishing targets is your slow part. Stay locked until each one drops.');
});

test('micro: overcorrecting', () => {
  expect(hintFor('micro', { onTime: 20, elapsed: 45, crossings: 80 })).toBe("You're overcorrecting. Make smaller, calmer adjustments.");
});
test('micro: lagging', () => {
  expect(hintFor('micro', { onTime: 20, elapsed: 45, crossings: 20 })).toBe("You're lagging behind it. Move with the target, not after it.");
});
test('micro: very steady when mostly on target', () => {
  expect(hintFor('micro', { onTime: 40, elapsed: 45, crossings: 20 })).toBe('Very steady. Push on to the next stage.');
});
