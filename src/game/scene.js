import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight,
  Mesh, MeshLambertMaterial, MeshBasicMaterial, PlaneGeometry, BoxGeometry, CapsuleGeometry, SphereGeometry, Group,
} from 'three';
import { verticalFov } from '../core/aim.js';

const TARGET_COLOR = 0xff3b5c;
const BODY_RADIUS = 0.25;
const EYE_HEIGHT = 1.6;

export function createScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new Scene();
  scene.background = new Color(0x2a2e35);
  scene.fog = new Fog(0x2a2e35, 30, 60);

  const camera = new PerspectiveCamera(60, 16 / 9, 0.05, 100);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, EYE_HEIGHT, 0);

  scene.add(new HemisphereLight(0xdfe6f0, 0x3a3d42, 1.2));
  const sun = new DirectionalLight(0xffffff, 1.0);
  sun.position.set(5, 10, 4);
  scene.add(sun);

  // Plain room: floor, back wall at z = -25, side walls at x = ±20.
  const room = new Group();
  const floor = new Mesh(new PlaneGeometry(40, 50), new MeshLambertMaterial({ color: 0x55595f }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -5;
  room.add(floor);
  const wallMat = new MeshLambertMaterial({ color: 0x6b7078 });
  const back = new Mesh(new BoxGeometry(40, 10, 0.5), wallMat);
  back.position.set(0, 5, -25);
  room.add(back);
  for (const x of [-20, 20]) {
    const side = new Mesh(new BoxGeometry(0.5, 10, 50), wallMat);
    side.position.set(x, 5, -5);
    room.add(side);
  }
  scene.add(room);

  // Pooled target meshes, reused every frame.
  const targetMat = new MeshLambertMaterial({ color: TARGET_COLOR, emissive: 0x5a0a18 });
  const fillMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const capsuleGeo = new CapsuleGeometry(BODY_RADIUS, 1, 4, 12); // scaled to the target's height
  const sphereGeo = new SphereGeometry(1, 16, 12); // scaled to the target's radius
  const fillGeo = new BoxGeometry(0.52, 0.06, 0.52);
  const pool = [];

  function poolItem(i) {
    if (!pool[i]) {
      const body = new Mesh(capsuleGeo, targetMat);
      const head = new Mesh(sphereGeo, targetMat);
      const fill = new Mesh(fillGeo, fillMat);
      scene.add(body, head, fill);
      pool[i] = { body, head, fill };
    }
    return pool[i];
  }

  // A marker straight ahead, used by the calibration screen.
  const marker = new Mesh(new BoxGeometry(0.15, 2, 0.15), new MeshBasicMaterial({ color: 0x4fd1c5 }));
  marker.position.set(0, 1, -15);
  marker.visible = false;
  scene.add(marker);

  let hFov = 90;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = verticalFov(hFov);
    camera.updateProjectionMatrix();
  }

  return {
    camera,
    setFov(deg) { hFov = deg; resize(); },
    setView(yaw, pitch) { camera.rotation.y = yaw; camera.rotation.x = pitch; },
    setMarker(visible) { marker.visible = visible; },
    /** @param targets Target[]  @param fills optional 0..1 per target, drawn as a white band rising up the body */
    setTargets(targets, fills = []) {
      targets.forEach((t, i) => {
        const it = poolItem(i);
        if (t.kind === 'head') {
          it.head.visible = true; it.body.visible = false; it.fill.visible = false;
          it.head.position.copy(t.position);
          it.head.scale.setScalar(t.radius);
        } else {
          it.body.visible = true; it.head.visible = false;
          // CapsuleGeometry(r, 1) is 1 + 2r tall; stretch it to the target's height.
          it.body.scale.set(1, t.height / (1 + 2 * BODY_RADIUS), 1);
          it.body.position.set(t.position.x, t.position.y + t.height / 2, t.position.z);
          const f = fills[i] ?? 0;
          it.fill.visible = f > 0;
          it.fill.position.set(t.position.x, t.position.y + f * t.height, t.position.z);
        }
      });
      for (let i = targets.length; i < pool.length; i++) {
        pool[i].body.visible = false; pool[i].head.visible = false; pool[i].fill.visible = false;
      }
    },
    render() { renderer.render(scene, camera); },
    resize,
  };
}
