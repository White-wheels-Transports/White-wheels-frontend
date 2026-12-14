import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { VehicleType } from '@/types/booking';
import { getFleetModel } from './fleetModels';

/*
 * Studio pictures of the real fleet models for the landing-page cards.
 *
 * One hidden WebGL renderer draws each vehicle once, at its presentation angle,
 * into a transparent PNG; the cards then show a plain <img>. No live canvases on
 * the page, so scrolling stays light and the browser's WebGL context limit is
 * never in play.
 */

/** Camera angle per vehicle: azimuth (0 = looking at the tail, nose is -z) and polar angle. */
const ANGLE: Record<VehicleType, { theta: number; phi: number; lookY: number }> = {
  car: { theta: 3.75, phi: 1.4, lookY: 0.42 },
  bus_hiace: { theta: 3.72, phi: 1.38, lookY: 0.46 },
  bus_hiace_18: { theta: 3.72, phi: 1.38, lookY: 0.46 },
  bus_coaster: { theta: 2.2, phi: 1.38, lookY: 0.46 },
  bike: { theta: 2.05, phi: 1.38, lookY: 0.5 },
};

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

let stage: Stage | null | undefined;

function getStage(): Stage | null {
  if (stage !== undefined) return stage;
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    scene.environmentIntensity = 0.9;

    scene.add(new THREE.HemisphereLight('#fff7e6', '#0a0a0a', 0.8));
    const key = new THREE.DirectionalLight('#fff6e8', 2.6);
    key.position.set(5, 11, 4);
    scene.add(key);
    // Warm rim light to echo the gold accents of the page
    const rim = new THREE.SpotLight('#f5c46b', 14, 30, Math.PI / 3, 0.6, 1.2);
    rim.position.set(-6, 7, -6);
    scene.add(rim);

    stage = { renderer, scene, camera: new THREE.PerspectiveCamera(28, 2, 0.1, 120) };
  } catch {
    stage = null; // No WebGL
  }
  return stage;
}

const cache = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

/**
 * A transparent PNG (data URL) of the vehicle, `width` x `height` CSS px at
 * the screen's pixel ratio. Rejects when WebGL or the model is unavailable.
 */
export function getVehicleSnapshot(type: VehicleType, width: number, height: number): Promise<string> {
  const key = `${type}:${width}x${height}`;
  let shot = cache.get(key);
  if (!shot) {
    // One render at a time: the stage is shared
    shot = queue.then(() => render(type, width, height));
    queue = shot.catch(() => undefined);
    shot.catch(() => cache.delete(key));
    cache.set(key, shot);
  }
  return shot;
}

async function render(type: VehicleType, width: number, height: number): Promise<string> {
  const s = getStage();
  if (!s) throw new Error('WebGL unavailable');
  const model = await getFleetModel(type);
  const dims = model.userData.dims as THREE.Vector3;
  const { theta, phi, lookY } = ANGLE[type];

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  s.renderer.setPixelRatio(ratio);
  s.renderer.setSize(width, height, false);
  s.camera.aspect = width / height;

  // Frame the vehicle's box so it fills FILL of the picture on its tighter side.
  // On-screen size goes roughly as 1 / distance, so a couple of passes settle it.
  const corners: THREE.Vector3[] = [];
  for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [-0.5, 0.5]) {
    corners.push(new THREE.Vector3(x * dims.x, y * dims.y, z * dims.z));
  }
  const look = new THREE.Vector3(0, lookY * dims.y, 0);
  const place = (d: number) => {
    s.camera.position.set(d * Math.sin(phi) * Math.sin(theta), d * Math.cos(phi), d * Math.sin(phi) * Math.cos(theta)).add(look);
    s.camera.lookAt(look);
    s.camera.updateProjectionMatrix();
    s.camera.updateMatrixWorld();
  };
  const extent = () => {
    let m = 0;
    for (const c of corners) {
      const p = c.clone().project(s.camera);
      m = Math.max(m, Math.abs(p.x), Math.abs(p.y));
    }
    return m;
  };
  const FILL = 0.84;
  let distance = 1.5 * Math.max(dims.x, dims.y, dims.z);
  for (let i = 0; i < 3; i++) {
    place(distance);
    distance *= extent() / FILL;
  }
  place(distance);

  // Models are cached and shared (see fleetModels): borrow, never dispose
  s.scene.add(model);
  try {
    s.renderer.render(s.scene, s.camera);
    return s.renderer.domElement.toDataURL('image/png');
  } finally {
    s.scene.remove(model);
  }
}
