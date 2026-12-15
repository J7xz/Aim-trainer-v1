import { test, expect } from 'vitest';
import * as THREE from 'three';
import { applyLook, countsToDegrees, verticalFov, aimDirection, isOnTarget, angularOffset } from '../src/core/aim.js';

const EYE = new THREE.Vector3(0, 1.6, 0);
const DEG = Math.PI / 180;

test('applyLook turns 360° for 360/deg counts', () => {
  const v = applyLook({ yaw: 0, pitch: 0 }, 360 / 0.05, 0, 0.05);
  expect(Math.abs(v.yaw)).toBeCloseTo(2 * Math.PI, 9);
});

test('applyLook clamps pitch to ±89°', () => {
  expect(applyLook({ yaw: 0, pitch: 0 }, 0, 1e6, 0.05).pitch).toBeCloseTo(-89 * DEG);
  expect(applyLook({ yaw: 0, pitch: 0 }, 0, -1e6, 0.05).pitch).toBeCloseTo(89 * DEG);
});

test('mouse right turns right, mouse down looks down', () => {
  const v = applyLook({ yaw: 0, pitch: 0 }, 100, 100, 0.05);
  const d = aimDirection(v.yaw, v.pitch);
  expect(d.x).toBeGreaterThan(0);
  expect(d.y).toBeLessThan(0);
});

test('countsToDegrees', () => {
  expect(countsToDegrees(7200, 0.05)).toBeCloseTo(360);
});

test('verticalFov of 90 at 16:9 is ~58.72', () => {
  expect(verticalFov(90)).toBeCloseTo(58.716, 2);
});

test('aimDirection default looks down -Z and is unit length', () => {
  const d = aimDirection(0, 0);
  expect(d.x).toBeCloseTo(0); expect(d.y).toBeCloseTo(0); expect(d.z).toBeCloseTo(-1);
  expect(aimDirection(0.7, -0.3).length()).toBeCloseTo(1);
});

test('aimDirection matches a Three.js camera with YXZ rotation', () => {
  const cam = new THREE.PerspectiveCamera();
  cam.rotation.order = 'YXZ';
  cam.rotation.y = 0.8; cam.rotation.x = -0.25;
  const want = new THREE.Vector3(); cam.getWorldDirection(want);
  const got = aimDirection(0.8, -0.25);
  expect(got.distanceTo(want)).toBeLessThan(1e-9);
});

test('ray hits body box ahead', () => {
  const t = { kind: 'body', position: new THREE.Vector3(0, 0, -12), height: 1.8 };
  expect(isOnTarget(EYE, aimDirection(0, 0), t)).toBe(true);
});

test('ray misses body to the side', () => {
  const t = { kind: 'body', position: new THREE.Vector3(2, 0, -12), height: 1.8 };
  expect(isOnTarget(EYE, aimDirection(0, 0), t)).toBe(false);
});

test('ray misses body above its height', () => {
  const t = { kind: 'body', position: new THREE.Vector3(0, 0, -12), height: 1.0 };
  expect(isOnTarget(EYE, aimDirection(0, 0), t)).toBe(false);
});

test('ray hits ball sphere only within radius', () => {
  const hit = { kind: 'ball', position: new THREE.Vector3(0, 1.6, -10), radius: 0.11 };
  const miss = { kind: 'ball', position: new THREE.Vector3(0.2, 1.6, -10), radius: 0.11 };
  expect(isOnTarget(EYE, aimDirection(0, 0), hit)).toBe(true);
  expect(isOnTarget(EYE, aimDirection(0, 0), miss)).toBe(false);
});

test('target behind camera never counts', () => {
  const t = { kind: 'body', position: new THREE.Vector3(0, 0, 12), height: 1.8 };
  expect(isOnTarget(EYE, aimDirection(0, 0), t)).toBe(false);
});

test('angularOffset right/up signs', () => {
  const o = angularOffset(EYE, aimDirection(0, 0), new THREE.Vector3(1, 2.6, -10));
  expect(o.right).toBeGreaterThan(0);
  expect(o.up).toBeGreaterThan(0);
  const o2 = angularOffset(EYE, aimDirection(0, 0), new THREE.Vector3(-1, 0.6, -10));
  expect(o2.right).toBeLessThan(0);
  expect(o2.up).toBeLessThan(0);
});

test('angularOffset is ~0 for the aim point and right for a point at 10°', () => {
  expect(angularOffset(EYE, aimDirection(0, 0), new THREE.Vector3(0, 1.6, -5)).right).toBeCloseTo(0);
  const p = EYE.clone().add(aimDirection(-10 * DEG, 0).multiplyScalar(10));
  expect(angularOffset(EYE, aimDirection(0, 0), p).right).toBeCloseTo(10, 5);
});
