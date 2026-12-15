import {
  BufferGeometry, BufferAttribute, Points, PointsMaterial, AdditiveBlending, CanvasTexture, Color,
} from 'three';

const LIFE = 0.4; // seconds a spark lives
const SPEED = [2.5, 6]; // m/s outward
const GRAVITY = 6;
const SPARK = new Color(0x00e5ff);
const HIDDEN = 1e5;

/** Soft round glow used for target halos and spark points (64 px radial gradient). */
export function makeHaloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/**
 * A fixed pool of sparks drawn as one Points object. Colours fade to black, which is invisible under
 * additive blending, so no per-point alpha is needed. Nothing is allocated after creation.
 */
export function createSparkPool(scene, max = 160, texture = null) {
  const pos = new Float32Array(max * 3).fill(HIDDEN);
  const col = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3);
  const age = new Float32Array(max).fill(LIFE);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  const mat = new PointsMaterial({
    size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, map: texture,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;

  return {
    emit(point, n) {
      for (let k = 0; k < n; k++) {
        const i = next;
        next = (next + 1) % max;
        // random direction on a sphere, biased slightly upward
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        const s = SPEED[0] + Math.random() * (SPEED[1] - SPEED[0]);
        vel[i * 3] = r * Math.cos(a) * s;
        vel[i * 3 + 1] = (u * 0.8 + 0.4) * s;
        vel[i * 3 + 2] = r * Math.sin(a) * s;
        pos[i * 3] = point.x; pos[i * 3 + 1] = point.y; pos[i * 3 + 2] = point.z;
        age[i] = 0;
      }
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (age[i] >= LIFE) continue;
        age[i] += dt;
        const j = i * 3;
        if (age[i] >= LIFE) {
          pos[j] = pos[j + 1] = pos[j + 2] = HIDDEN;
          col[j] = col[j + 1] = col[j + 2] = 0;
          continue;
        }
        vel[j + 1] -= GRAVITY * dt;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const f = 1 - age[i] / LIFE;
        col[j] = SPARK.r * f + f * f * 0.6; col[j + 1] = SPARK.g * f + f * f * 0.6; col[j + 2] = SPARK.b * f + f * f * 0.6;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    get live() { let n = 0; for (let i = 0; i < max; i++) if (age[i] < LIFE) n++; return n; },
  };
}
