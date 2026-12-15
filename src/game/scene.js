import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, Vector3,
  Mesh, MeshLambertMaterial, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, BoxGeometry,
  CapsuleGeometry, SphereGeometry, Group, Sprite, SpriteMaterial, AdditiveBlending,
} from 'three';
import { verticalFov } from '../core/aim.js';
import { createSparkPool, makeHaloTexture } from './fx.js';

const EYE_HEIGHT = 1.6;
const BODY_RADIUS = 0.25;
const HEAD_RADIUS = 0.13;
const CAPSULE_LENGTH = 1; // CapsuleGeometry(BODY_RADIUS, 1) is 1 + 2r = 1.5 m tall before scaling
const FLASH_TIME = 0.08;

const PALETTE = {
  background: 0x2b2e31,
  floor: 0x4a443c,
  wall: 0x52575d, // renders near #3a3e42–#44494e under the room lights
  seam: 0x3a3e42,
  ceiling: 0x303337,
  lane: 0xe9c46a,
  light: 0xfff7d6,
  target: 0x0077ff,
  glow: 0x00e5ff,
};

const WHITE = new Color(0xffffff);
const GLOW = new Color(PALETTE.glow);

function buildRoom() {
  const room = new Group();
  const floor = new Mesh(new PlaneGeometry(40, 50), new MeshLambertMaterial({ color: PALETTE.floor }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -5;
  room.add(floor);

  const ceiling = new Mesh(new PlaneGeometry(40, 50), new MeshBasicMaterial({ color: PALETTE.ceiling }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 7, -5);
  room.add(ceiling);

  const wallMat = new MeshLambertMaterial({ color: PALETTE.wall });
  const seamMat = new MeshLambertMaterial({ color: PALETTE.seam });
  const back = new Mesh(new BoxGeometry(40, 7, 0.5), wallMat);
  back.position.set(0, 3.5, -25);
  room.add(back);
  const backSeam = new BoxGeometry(0.06, 7, 0.1);
  for (let x = -19.2; x < 20; x += 2.4) {
    const s = new Mesh(backSeam, seamMat);
    s.position.set(x, 3.5, -24.72);
    room.add(s);
  }
  const sideSeam = new BoxGeometry(0.1, 7, 0.06);
  for (const x of [-20, 20]) {
    const side = new Mesh(new BoxGeometry(0.5, 7, 50), wallMat);
    side.position.set(x, 3.5, -5);
    room.add(side);
    for (let z = -24; z < 20; z += 2.4) {
      const s = new Mesh(sideSeam, seamMat);
      s.position.set(x - Math.sign(x) * 0.28, 3.5, z);
      room.add(s);
    }
  }

  const laneMat = new MeshBasicMaterial({ color: PALETTE.lane });
  const laneGeo = new BoxGeometry(0.08, 0.01, 22);
  for (const x of [-6, -2, 2, 6]) {
    const lane = new Mesh(laneGeo, laneMat);
    lane.position.set(x, 0.005, -13);
    room.add(lane);
  }

  const lightMat = new MeshBasicMaterial({ color: PALETTE.light });
  const lightGeo = new BoxGeometry(0.5, 0.08, 40);
  for (const x of [-8, 0, 8]) {
    const strip = new Mesh(lightGeo, lightMat);
    strip.position.set(x, 6.9, -5);
    room.add(strip);
  }
  return room;
}

export function createScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new Scene();
  scene.background = new Color(PALETTE.background);
  scene.fog = new Fog(PALETTE.background, 32, 60);

  const camera = new PerspectiveCamera(60, 16 / 9, 0.05, 100);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, EYE_HEIGHT, 0);

  scene.add(new HemisphereLight(PALETTE.light, 0x6a645a, 2.6));
  const key = new DirectionalLight(PALETTE.light, 1.2);
  key.position.set(3, 10, 6);
  scene.add(key);
  scene.add(buildRoom());

  const haloTexture = makeHaloTexture();
  const sparks = createSparkPool(scene, 160, haloTexture);

  // Pooled target meshes. Each pool slot owns its materials so it can be brightened, filled or flashed alone.
  const capsuleGeo = new CapsuleGeometry(BODY_RADIUS, CAPSULE_LENGTH, 4, 12);
  const sphereGeo = new SphereGeometry(1, 20, 14);
  const pool = [];
  let glow = true;

  function poolItem(i) {
    if (!pool[i]) {
      const bodyMat = new MeshStandardMaterial({ color: PALETTE.target, emissive: PALETTE.glow, emissiveIntensity: 0.55, roughness: 0.5 });
      const headMat = bodyMat.clone();
      headMat.emissiveIntensity = 0.9;
      const body = new Mesh(capsuleGeo, bodyMat);
      const head = new Mesh(sphereGeo, headMat);
      const halo = new Sprite(new SpriteMaterial({
        map: haloTexture, color: PALETTE.glow, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55,
      }));
      scene.add(body, head, halo);
      pool[i] = { body, head, halo, bodyMat, headMat, flash: 0 };
    }
    return pool[i];
  }

  function tint(it, fill, on) {
    const boost = on ? 0.5 : 0;
    if (it.flash > 0) {
      it.bodyMat.emissive.copy(WHITE); it.headMat.emissive.copy(WHITE);
      it.bodyMat.emissiveIntensity = it.headMat.emissiveIntensity = 1.6;
      return;
    }
    it.bodyMat.emissive.copy(GLOW).lerp(WHITE, fill);
    it.headMat.emissive.copy(GLOW).lerp(WHITE, fill);
    it.bodyMat.emissiveIntensity = 0.55 + boost;
    it.headMat.emissiveIntensity = 0.9 + boost;
    it.halo.material.opacity = on ? 0.8 : 0.55;
  }

  // A marker straight ahead, used by the calibration screen.
  const marker = new Mesh(new BoxGeometry(0.15, 2, 0.15), new MeshBasicMaterial({ color: PALETTE.glow }));
  marker.position.set(0, 1, -15);
  marker.visible = false;
  scene.add(marker);

  let hFov = 90;
  const projected = new Vector3();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = verticalFov(hFov);
    camera.updateProjectionMatrix();
  }

  return {
    camera,
    renderer,
    setFov(deg) { hFov = deg; resize(); },
    setView(yaw, pitch) { camera.rotation.y = yaw; camera.rotation.x = pitch; },
    setMarker(visible) { marker.visible = visible; },
    setGlow(on) {
      glow = on;
      if (!on) for (const it of pool) it.halo.visible = false;
    },
    /**
     * @param targets Target[]
     * @param fills optional 0..1 per target (Switch kill progress): the glow whitens as it fills
     * @param onTargetIndex the target under the crosshair, drawn brighter; -1 for none
     */
    setTargets(targets, fills = [], onTargetIndex = -1) {
      targets.forEach((t, i) => {
        const it = poolItem(i);
        tint(it, fills[i] ?? 0, i === onTargetIndex);
        it.halo.visible = glow;
        if (t.kind === 'ball') {
          it.body.visible = false;
          it.head.visible = true;
          it.head.position.copy(t.position);
          it.head.scale.setScalar(t.radius);
          it.halo.position.copy(t.position);
          it.halo.scale.setScalar(t.radius * 2 * 2.2);
        } else {
          const bodyLength = t.height - 2 * HEAD_RADIUS;
          it.body.visible = true;
          it.head.visible = true;
          it.body.scale.set(1, bodyLength / (CAPSULE_LENGTH + 2 * BODY_RADIUS), 1);
          it.body.position.set(t.position.x, t.position.y + bodyLength / 2, t.position.z);
          it.head.scale.setScalar(HEAD_RADIUS);
          it.head.position.set(t.position.x, t.position.y + t.height - HEAD_RADIUS, t.position.z);
          it.halo.position.set(t.position.x, t.position.y + t.height / 2, t.position.z);
          it.halo.scale.set(BODY_RADIUS * 2 * 1.6 * 1.5, t.height * 1.6, 1);
        }
      });
      for (let i = targets.length; i < pool.length; i++) {
        pool[i].body.visible = false; pool[i].head.visible = false; pool[i].halo.visible = false;
      }
    },
    /** Sparks at a point; half as many with Glow off. */
    burst(point, count) { sparks.emit(point, glow ? count : Math.ceil(count / 2)); },
    /** Turn target `index` white for 80 ms. */
    flash(index) { poolItem(index).flash = FLASH_TIME; },
    update(dt) {
      sparks.update(dt);
      for (const it of pool) if (it.flash > 0) it.flash = Math.max(0, it.flash - dt);
    },
    /** Where a world point lands on the canvas, in CSS pixels. */
    projectToScreen(point) {
      projected.copy(point).project(camera);
      const visible = projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      return { x: (projected.x + 1) / 2 * w, y: (1 - projected.y) / 2 * h, visible };
    },
    get liveSparks() { return sparks.live; },
    render() { renderer.render(scene, camera); },
    resize,
  };
}
