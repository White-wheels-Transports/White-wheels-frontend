import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import type { VehicleType } from '@/types/booking';
import { getBadgeTexture, getLiveryTexture, getPlateTexture } from './brandTextures';

type Art = 'livery' | 'badge' | 'plate';
/** Width : height of each artwork */
const ART_ASPECT: Record<Art, number> = { livery: 4, badge: 1, plate: 4 };

/*
 * Real fleet models (public/models/fleet, glTF + meshopt + WebP), dressed in the
 * White Wheels livery at load time. Sources and licences: public/models/fleet/CREDITS.md.
 *
 * Every model is normalised the same way: nose towards -z, wheels on y = 0,
 * centred, scaled to the real vehicle's length in metres.
 */

interface LiveryDecal {
  /** Position along the body: -0.5 = nose, 0.5 = tail */
  along: number;
  /** Height as a fraction of the vehicle's height */
  height: number;
  /** Decal width in metres */
  width: number;
  /** Which texture to project */
  art?: 'livery' | 'badge';
}

interface PartDecal {
  /** Matches the mesh (or its parent) name */
  target: RegExp;
  /** Both flanks, or the rear face */
  face: 'sides' | 'tail';
  art: Art;
  /** Share of the part's width the artwork covers */
  fill: number;
}

interface FleetModelSpec {
  url: string;
  /** Real overall length, metres */
  length: number;
  /** Extra turn (radians, about y) after the long axis is put on z, so the nose faces -z (these models are authored nose +z) */
  yaw: number;
  /** Livery on both flanks */
  sides: LiveryDecal[];
  /** Emblem on the nose: height fraction and diameter (m) */
  noseBadge?: { height: number; size: number };
  /** Artwork aimed at a named part (cargo box, plate), wherever it sits */
  parts?: PartDecal[];
  /** Model-specific repaint (paint colour, plates, cargo box) */
  dress?: (root: THREE.Object3D) => void;
}

const PEARL = new THREE.Color('#ECEAE4');
const NAVY = new THREE.Color('#16213A');

function materialsOf(root: THREE.Object3D, test: (mesh: THREE.Mesh, mat: THREE.MeshStandardMaterial) => boolean) {
  const out: [THREE.Mesh, THREE.MeshStandardMaterial][] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (m instanceof THREE.MeshStandardMaterial && test(o, m)) out.push([o, m]);
  });
  return out;
}

const FLEET_MODELS: Record<VehicleType, FleetModelSpec> = {
  car: {
    url: '/models/fleet/camry.glb',
    length: 4.88,
    yaw: Math.PI,
    sides: [{ along: 0.06, height: 0.42, width: 1.45 }],
    noseBadge: undefined, // the model has its own grille emblem
    dress(root) {
      for (const [, m] of materialsOf(root, (_, m) => /paint/i.test(m.name))) {
        m.color.copy(PEARL);
        m.metalness = 0.35;
        m.roughness = 0.28;
      }
      // The creator's watermark plate becomes a White Wheels plate
      for (const [, m] of materialsOf(root, (_, m) => /nomer|plate/i.test(m.map?.name ?? '') || /nomer|plate/i.test(m.name))) {
        m.map = getPlateTexture(true);
        m.color.set('#ffffff');
        m.needsUpdate = true;
      }
    },
  },
  bus_hiace: {
    url: '/models/fleet/hiace.glb',
    length: 5.38,
    yaw: Math.PI,
    sides: [{ along: 0.12, height: 0.5, width: 1.9 }],
    noseBadge: { height: 0.36, size: 0.2 },
  },
  bus_hiace_18: {
    url: '/models/fleet/hiace.glb',
    length: 5.92,
    yaw: Math.PI,
    sides: [{ along: 0.12, height: 0.5, width: 2.1 }],
    noseBadge: { height: 0.36, size: 0.2 },
  },
  bus_coaster: {
    url: '/models/fleet/coaster.glb',
    length: 6.99,
    yaw: Math.PI,
    // Behind the passenger door, under the windows
    sides: [{ along: 0.1, height: 0.43, width: 2.3 }],
    noseBadge: { height: 0.3, size: 0.26 },
  },
  bike: {
    url: '/models/fleet/courier-bike.glb',
    length: 2.05,
    yaw: 0, // authored along x; the quarter turn alone already puts its nose at -z
    sides: [],
    parts: [
      { target: /^box/i, face: 'sides', art: 'livery', fill: 0.9 },
      { target: /^box/i, face: 'tail', art: 'badge', fill: 0.55 },
      { target: /^plate_license_plate/i, face: 'tail', art: 'plate', fill: 0.92 },
    ],
    dress(root) {
      // The original plate lettering is geometry: remove it (a White Wheels plate is applied instead)
      root.traverse((o) => {
        if (/license_text/i.test(o.name)) o.visible = false;
      });
      // Exported as alpha-blended throughout: make solid parts opaque (sorting, decals)
      for (const [, m] of materialsOf(root, (_, m) => !/glass|mirror|light/i.test(m.name))) {
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
      }
      // The model ships in another delivery company's teal: box goes pearl, bodywork navy
      const isBox = (o: THREE.Object3D) => /^(box|lid)/i.test(o.name) || /^(box|lid)/i.test(o.parent?.name ?? '');
      const shared = new Map<THREE.Material, { box: THREE.MeshStandardMaterial; body: THREE.MeshStandardMaterial }>();
      for (const [mesh, m] of materialsOf(root, (_, m) => /blue/i.test(m.name))) {
        let pair = shared.get(m);
        if (!pair) {
          const box = m.clone();
          box.color.copy(PEARL);
          box.metalness = 0.2;
          box.roughness = 0.35;
          const body = m.clone();
          body.color.copy(NAVY);
          body.metalness = 0.6;
          body.roughness = 0.25;
          pair = { box, body };
          shared.set(m, pair);
        }
        mesh.material = isBox(mesh) ? pair.box : pair.body;
      }
    },
  },
};

let loader: GLTFLoader | null = null;
const gltfCache = new Map<string, Promise<THREE.Group>>();

function loadScene(url: string): Promise<THREE.Group> {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  let p = gltfCache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((g) => g.scene);
    p.catch(() => gltfCache.delete(url));
    gltfCache.set(url, p);
  }
  return p;
}

function decalMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.32,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

/**
 * Projects artwork onto the body like a vinyl wrap: a ray from outside finds
 * the panel, and a decal is cut from that mesh so it follows the curvature.
 */
function wrapDecal(
  root: THREE.Object3D,
  bodies: THREE.Mesh[],
  from: THREE.Vector3,
  dir: THREE.Vector3,
  size: THREE.Vector3,
  material: THREE.Material
) {
  const ray = new THREE.Raycaster(from, dir.clone().normalize());
  const hit = ray.intersectObjects(bodies, false).find((h) => {
    const m = (h.object as THREE.Mesh).material as THREE.Material;
    return !m.transparent && h.face;
  });
  if (!hit || !hit.face) return;
  const mesh = hit.object as THREE.Mesh;
  // Project straight along the ray (not the face normal) so the lettering stays level
  const helper = new THREE.Object3D();
  helper.position.copy(hit.point);
  helper.lookAt(hit.point.clone().sub(dir));
  const geo = new DecalGeometry(mesh, hit.point, helper.rotation, size);
  const decal = new THREE.Mesh(geo, material);
  decal.renderOrder = 2;
  decal.userData.decal = true;
  // DecalGeometry is built in world space; the root stays at the origin unrotated
  root.add(decal);
}

function prepare(type: VehicleType, source: THREE.Group): THREE.Group {
  const spec = FLEET_MODELS[type];
  const model = source.clone(true);
  // Own materials per vehicle (dress() edits them)
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    }
  });

  const root = new THREE.Group();
  const orient = new THREE.Group();
  orient.add(model);
  root.add(orient);

  // Long axis onto z, then the per-model turn so the nose faces -z
  let box = new THREE.Box3().setFromObject(model);
  const ext = box.getSize(new THREE.Vector3());
  orient.rotation.y = (ext.x > ext.z ? Math.PI / 2 : 0) + spec.yaw;
  orient.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(orient);
  const size = box.getSize(new THREE.Vector3());
  const scale = spec.length / size.z;
  orient.scale.setScalar(scale);
  orient.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(orient);
  const centre = box.getCenter(new THREE.Vector3());
  orient.position.set(-centre.x, -box.min.y, -centre.z);
  root.updateMatrixWorld(true);

  spec.dress?.(model);

  box = new THREE.Box3().setFromObject(orient);
  const dims = box.getSize(new THREE.Vector3());
  const bodies: THREE.Mesh[] = [];
  model.traverse((o) => o instanceof THREE.Mesh && bodies.push(o));

  const livery = decalMaterial(getLiveryTexture());
  for (const d of spec.sides) {
    const z = d.along * dims.z;
    const y = d.height * dims.y;
    const decalSize = new THREE.Vector3(d.width, d.width / 4, 0.6);
    for (const side of [1, -1]) {
      wrapDecal(
        root,
        bodies,
        new THREE.Vector3(side * (dims.x + 2), y, z),
        new THREE.Vector3(-side, 0, 0),
        decalSize,
        livery
      );
    }
  }
  const arts: Record<Art, THREE.Material> = {
    livery,
    badge: decalMaterial(getBadgeTexture()),
    plate: decalMaterial(getPlateTexture(false)),
  };
  for (const part of spec.parts ?? []) {
    const named = (o: THREE.Object3D) => part.target.test(o.name) || part.target.test(o.parent?.name ?? '');
    const targets = bodies.filter((m) => m.visible && named(m));
    if (!targets.length) continue;
    const pb = new THREE.Box3();
    targets.forEach((t) => pb.expandByObject(t));
    const c = pb.getCenter(new THREE.Vector3());
    const ps = pb.getSize(new THREE.Vector3());
    if (part.face === 'sides') {
      const w = ps.z * part.fill;
      const size = new THREE.Vector3(w, w / ART_ASPECT[part.art], ps.x * 0.5); // half depth: never reaches the far face
      for (const side of [1, -1]) {
        wrapDecal(root, targets, new THREE.Vector3(side * (dims.x + 2), c.y, c.z), new THREE.Vector3(-side, 0, 0), size, arts[part.art]);
      }
    } else {
      const w = Math.min(ps.x, ps.y * ART_ASPECT[part.art]) * part.fill;
      const size = new THREE.Vector3(w, w / ART_ASPECT[part.art], Math.min(ps.z * 0.5, 0.3));
      // Nose is -z, so the tail faces +z
      wrapDecal(root, targets, new THREE.Vector3(c.x, c.y, dims.z + 2), new THREE.Vector3(0, 0, -1), size, arts[part.art]);
    }
  }

  if (spec.noseBadge) {
    const s = spec.noseBadge.size;
    wrapDecal(
      root,
      bodies,
      new THREE.Vector3(0, spec.noseBadge.height * dims.y, -(dims.z + 2)),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(s, s, 0.4),
      decalMaterial(getBadgeTexture())
    );
  }

  // Soft contact shadow
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.x * 1.5, dims.z * 1.25),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  root.add(shadow);

  root.userData.dims = dims;
  return root;
}

const prepared = new Map<VehicleType, Promise<THREE.Group>>();

/** The branded model for a vehicle (loaded and dressed once, then reused). */
export function getFleetModel(type: VehicleType): Promise<THREE.Group> {
  let p = prepared.get(type);
  if (!p) {
    p = loadScene(FLEET_MODELS[type].url).then((scene) => prepare(type, scene));
    p.catch(() => prepared.delete(type));
    prepared.set(type, p);
  }
  return p;
}

/** Warm the cache for the other vehicles while the browser is idle. */
export function prefetchFleetModels(except: VehicleType) {
  const run = () => {
    (Object.keys(FLEET_MODELS) as VehicleType[])
      .filter((t) => t !== except)
      .forEach((t) => void getFleetModel(t).catch(() => undefined));
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}
