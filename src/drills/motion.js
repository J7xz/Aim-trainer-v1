import { Vector3 } from 'three';
import { randRange } from '../core/rng.js';

/** A player-sized target strafing along x at z = -distance, with random reversals, jumps and slides. */
export function createStrafeMotion(p, rng) {
  const m = {
    position: new Vector3(0, 0, -p.distance),
    height: p.height,
    time: 0,
    events: [],
    update,
  };
  let dir = rng() < 0.5 ? -1 : 1;
  let nextReverse = randRange(rng, ...p.reverseInterval);
  let slideLeft = 0;
  let vy = 0;

  function reverse() {
    dir = -dir;
    m.events.push({ t: m.time, type: 'reverse' });
    nextReverse = m.time + randRange(rng, ...p.reverseInterval);
    const grounded = m.position.y === 0 && slideLeft <= 0;
    if (!grounded) return;
    if (rng() < p.jumpChance) {
      vy = p.jumpVy;
      m.events.push({ t: m.time, type: 'jump' });
    } else if (rng() < p.slideChance) {
      slideLeft = p.slideDuration;
      m.events.push({ t: m.time, type: 'slide' });
    }
  }

  function update(dt) {
    m.time += dt;
    if (m.time >= nextReverse) reverse();

    const speed = p.speed * (slideLeft > 0 ? p.slideMult : 1);
    m.position.x += dir * speed * dt;
    if (Math.abs(m.position.x) > p.halfWidth) {
      m.position.x = Math.sign(m.position.x) * p.halfWidth;
      if (Math.sign(m.position.x) === dir) reverse();
    }

    if (slideLeft > 0) slideLeft = Math.max(0, slideLeft - dt);
    if (m.position.y > 0 || vy > 0) {
      vy -= p.gravity * dt;
      m.position.y += vy * dt;
      if (m.position.y <= 0) { m.position.y = 0; vy = 0; }
    }
    m.height = slideLeft > 0 ? p.slideHeight : p.height;
  }

  return m;
}

/** Random wandering inside center ± halfExtent (axes with 0 extent stay fixed). */
export function createWander({ speed, interval, center, halfExtent, start }, rng) {
  const w = { position: (start ?? center).clone(), update };
  const vel = new Vector3();
  let timer = 0;

  function pickDirection() {
    vel.set(
      halfExtent.x > 0 ? randRange(rng, -1, 1) : 0,
      halfExtent.y > 0 ? randRange(rng, -1, 1) : 0,
      halfExtent.z > 0 ? randRange(rng, -1, 1) : 0,
    );
    if (vel.lengthSq() === 0) vel.set(halfExtent.x > 0 ? 1 : 0, halfExtent.x > 0 ? 0 : 1, 0);
    vel.normalize().multiplyScalar(speed);
    timer = randRange(rng, ...interval);
  }
  pickDirection();

  function update(dt) {
    timer -= dt;
    if (timer <= 0) pickDirection();
    w.position.addScaledVector(vel, dt);
    let hitEdge = false;
    for (const axis of ['x', 'y', 'z']) {
      const lo = center[axis] - halfExtent[axis];
      const hi = center[axis] + halfExtent[axis];
      if (w.position[axis] < lo) { w.position[axis] = lo; hitEdge = true; }
      if (w.position[axis] > hi) { w.position[axis] = hi; hitEdge = true; }
    }
    if (hitEdge) pickDirection();
  }

  return w;
}
