import { Vector3, Ray, Box3, Sphere } from 'three';

const DEG = Math.PI / 180;
const MAX_PITCH = 89 * DEG;
const BODY_HALF_WIDTH = 0.25; // body box is 0.5 wide and 0.5 deep

/** Turn the view by raw mouse counts. Right turns right (yaw decreases), down looks down. */
export function applyLook(view, dx, dy, degPerCount) {
  const yaw = view.yaw - dx * degPerCount * DEG;
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, view.pitch - dy * degPerCount * DEG));
  return { yaw, pitch };
}

export function countsToDegrees(counts, degPerCount) {
  return counts * degPerCount;
}

/** Horizontal FOV (as set at refAspect) to Three.js vertical FOV, in degrees. */
export function verticalFov(hFovDeg, refAspect = 16 / 9) {
  return (2 * Math.atan(Math.tan((hFovDeg * DEG) / 2) / refAspect)) / DEG;
}

/** Unit aim vector for a camera with rotation.order 'YXZ', rotation.y = yaw, rotation.x = pitch. */
export function aimDirection(yaw, pitch) {
  const c = Math.cos(pitch);
  return new Vector3(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
}

const _ray = new Ray();
const _box = new Box3();
const _sphere = new Sphere();
const _min = new Vector3();
const _max = new Vector3();

export function isOnTarget(origin, dir, target) {
  _ray.set(origin, dir);
  if (target.kind === 'ball') {
    _sphere.set(target.position, target.radius);
    return _ray.intersectsSphere(_sphere);
  }
  const p = target.position;
  _min.set(p.x - BODY_HALF_WIDTH, p.y, p.z - BODY_HALF_WIDTH);
  _max.set(p.x + BODY_HALF_WIDTH, p.y + target.height, p.z + BODY_HALF_WIDTH);
  _box.set(_min, _max);
  return _ray.intersectsBox(_box);
}

/** Where a point sits relative to the aim, in degrees: right > 0 is right of the crosshair, up > 0 is above. */
export function angularOffset(origin, dir, point) {
  const fwd = dir.clone().normalize();
  const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, fwd);
  const v = point.clone().sub(origin);
  const f = v.dot(fwd);
  return {
    right: Math.atan2(v.dot(right), f) / DEG,
    up: Math.atan2(v.dot(up), f) / DEG,
  };
}
