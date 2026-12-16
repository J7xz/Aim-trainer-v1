import { Vector3 } from 'three';
import { randRange } from '../core/rng.js';

const HEIGHT = 1.8;
const STOP = [0.2, 0.5]; // seconds standing still
const DOUBLE_BACK = [0.12, 0.25]; // seconds of the quick A-D reversal
const JUMP_VY = 4.5;
const GRAVITY = 12;
const CENTRE_PULL = 0.4; // at the edge, a new direction points inward 90% of the time

/**
 * A target strafing along x at z = -distance in random segments: each picks a direction, speed and length,
 * so turns come at random times and places. A segment may instead be a stop or a quick double-back, and a
 * moving segment may start with a jump. The range edge only clamps and starts a new inward segment.
 *
 * p = { distance, halfWidth, speed: [lo, hi], segment: [lo, hi], stopChance, doubleBackChance, jumpChance }
 */
export function createSprayMotion(p, rng, startX) {
  const m = {
    position: new Vector3(startX ?? randRange(rng, -p.halfWidth / 2, p.halfWidth / 2), 0, -p.distance),
    height: HEIGHT,
    time: 0,
    turns: [], // x where the moving direction changed
    edgeTurns: 0,
    update,
  };
  let mode = 'move'; // 'move' | 'stop' | 'back'
  let dir = 1;
  let lastMoveDir = 0; // direction of the last moving segment; 0 before the first
  let speed = 0;
  let left = 0;
  let vy = 0;

  function setDir(d) {
    if (lastMoveDir !== 0 && d !== lastMoveDir) m.turns.push(m.position.x);
    dir = d;
    lastMoveDir = d;
  }

  function startMove(d) {
    mode = 'move';
    setDir(d);
    speed = randRange(rng, ...p.speed);
    left = randRange(rng, ...p.segment);
    if (m.position.y === 0 && vy === 0 && rng() < p.jumpChance) vy = JUMP_VY;
  }

  function randomDir() {
    const lean = (m.position.x / p.halfWidth) * CENTRE_PULL; // > 0: right of centre, lean left
    return rng() < 0.5 + lean ? -1 : 1;
  }

  function nextSegment() {
    if (mode === 'back') { startMove(-dir); return; } // finish the A-D: back the way it was going
    if (mode === 'move' && rng() < p.stopChance) {
      mode = 'stop';
      left = randRange(rng, ...STOP);
      return;
    }
    if (mode === 'move' && rng() < p.doubleBackChance) {
      mode = 'back';
      setDir(-dir);
      left = randRange(rng, ...DOUBLE_BACK);
      return;
    }
    startMove(randomDir());
  }

  nextSegment();

  function update(dt) {
    m.time += dt;
    left -= dt;
    if (left <= 0) nextSegment();

    if (mode !== 'stop') {
      m.position.x += dir * speed * dt;
      if (Math.abs(m.position.x) >= p.halfWidth) {
        m.position.x = Math.sign(m.position.x) * p.halfWidth;
        const inward = -Math.sign(m.position.x);
        if (inward !== lastMoveDir) m.edgeTurns++;
        startMove(inward);
      }
    }

    if (m.position.y > 0 || vy > 0) {
      vy -= GRAVITY * dt;
      m.position.y += vy * dt;
      if (m.position.y <= 0) { m.position.y = 0; vy = 0; }
    }
  }

  return m;
}
