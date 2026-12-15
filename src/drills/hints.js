// Simple rules: the first one that matches wins.

function strafeHint(s) {
  const off = s.offAfterReverse + s.offAfterJumpSlide + s.offOther;
  const share = (x) => (off > 0 ? x / off : 0);
  if (share(s.offAfterReverse) >= 0.5) return 'You lose it mostly right after it changes direction.';
  if (share(s.offAfterJumpSlide) >= 0.4) return 'Jumps and slides throw you off. Watch its feet, not just its body.';
  if (s.elapsed > 0 && (100 * s.onTime) / s.elapsed < 40) return 'Try a slower speed and focus on staying smooth.';
  return 'Solid tracking. Try the next difficulty when it feels easy.';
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
  if (s.elapsed > 0 && s.onTime / s.elapsed >= 0.8) return 'Very steady. Try the next difficulty when it feels easy.';
  if (s.elapsed > 0 && s.crossings / s.elapsed > 1.5) return "You're overcorrecting. Make smaller, calmer adjustments.";
  return "You're lagging behind it. Move with the target, not after it.";
}

const RULES = { strafe: strafeHint, flick: flickHint, switch: switchHint, micro: microHint };

export function hintFor(drillId, stats) {
  return RULES[drillId]?.(stats) ?? '';
}
