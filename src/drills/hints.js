// Simple rules: the first one that matches wins.

function strafeHint(s) {
  const off = s.offAfterReverse + s.offAfterJumpSlide + s.offOther;
  const share = (x) => (off > 0 ? x / off : 0);
  // Compare how often you're off target just after a reversal with how often you're off otherwise,
  // so busy stages (where most time is "just after a reversal") don't always trigger this hint.
  const window = s.windowTime ?? 0;
  const outside = s.elapsed - window;
  const inRate = window > 0 ? s.offAfterReverse / window : 0;
  const outRate = outside > 0 ? (off - s.offAfterReverse) / outside : 0;
  if (s.offAfterReverse > 0 && inRate >= 1.5 * outRate) return 'You lose it mostly right after it changes direction.';
  if (share(s.offAfterJumpSlide) >= 0.4) return 'Jumps and slides throw you off. Watch its feet, not just its body.';
  if (s.elapsed > 0 && (100 * s.onTime) / s.elapsed < 40) return 'Try replaying an earlier stage and focus on staying smooth.';
  return 'Solid tracking. Push on to the next stage.';
}

function flickHint(s) {
  if (s.hits === 0 && s.misses === 0) return 'Move onto the target and click to hit it.';
  if (s.misses >= 3 && s.overshoots / s.misses >= 0.6) return 'Your flicks overshoot. Try slowing down near the target.';
  if (s.misses >= 3 && s.undershoots / s.misses >= 0.6) return 'Your flicks stop short. Commit to the full movement.';
  if (s.avgTime > 0.9) return "You're accurate but slow. Try to move as soon as it appears.";
  if (s.accuracy < 0.7) return 'Lots of misses. Aim for clean hits before speed.';
  return 'Sharp flicking.';
}

function switchHint(s) {
  if (s.switchTime > s.onTime) return 'Most time goes to moving between targets. Snap to the next one faster.';
  return 'Finishing targets is your slow part. Stay locked until each one drops.';
}

function microHint(s) {
  if (s.elapsed > 0 && s.onTime / s.elapsed >= 0.8) return 'Very steady. Push on to the next stage.';
  if (s.elapsed > 0 && s.crossings / s.elapsed > 1.5) return "You're overcorrecting. Make smaller, calmer adjustments.";
  return "You're lagging behind it. Move with the target, not after it.";
}

const RULES = { strafe: strafeHint, flick: flickHint, switch: switchHint, micro: microHint };

export function hintFor(drillId, stats) {
  return RULES[drillId]?.(stats) ?? '';
}
