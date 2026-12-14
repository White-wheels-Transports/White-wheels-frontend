import * as THREE from 'three';
import { emblemTexture, wordmarkTexture } from './livery';

/**
 * White Wheels fleet built from code (no downloaded models): side profiles in
 * metres, extruded with rounded edges into pearl-white bodies, a continuous
 * band of black glass, gold livery and turned wheels with gold hubs.
 *
 * Every vehicle faces +x with its wheels on y = 0 and its centre line on z = 0.
 * Spinning parts carry `userData.spin` (+1 / -1) so the scene can roll them.
 */

export type VehicleKind = 'sedan' | 'van' | 'highvan' | 'coach' | 'courier';

export interface BuiltVehicle {
  group: THREE.Group;
  length: number;
  height: number;
  width: number;
  wheelRadius: number;
  /** Front lamp centre (local), for the headlight beam. */
  lamp: THREE.Vector3;
  dispose(): void;
}

type Mats = ReturnType<typeof makeMaterials>;

function makeMaterials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({
      color: 0xf4f4f1,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xfff4dc),
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x040506,
      roughness: 0.08,
      metalness: 0.1,
      envMapIntensity: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
    }),
    trim: new THREE.MeshStandardMaterial({ color: 0x131417, roughness: 0.55, metalness: 0.2 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.92 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.3, metalness: 0.85 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.18, metalness: 1 }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xffaa00,
      roughness: 0.25,
      metalness: 0.9,
      emissive: 0xffaa00,
      emissiveIntensity: 0.18,
    }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff7e3 }),
    tail: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
    edge: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
    amber: new THREE.MeshBasicMaterial({ color: 0xffaa00 }),
  };
}

/* ─── Helpers ─────────────────────────────────────────────────────── */

function extrude(shape: THREE.Shape, width: number, mat: THREE.Material, bevel = 0.06) {
  const depth = Math.max(0.01, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 32,
  });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A thin panel lying on the sloped line a→b, pushed `out` along its outward normal (windscreens). */
function slopePanel(a: [number, number], b: [number, number], width: number, mat: THREE.Material, out = 0.07, inset = 0.06) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const nx = dy / len;
  const ny = -dx / len;
  const mesh = box(0.02, len - inset * 2, width, mat);
  mesh.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  mesh.position.set((a[0] + b[0]) / 2 + nx * out, (a[1] + b[1]) / 2 + ny * out, 0);
  return mesh;
}

/** A flat decal on the near (+z) side. */
function decal(tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.35,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z + 0.004);
  return mesh;
}

/** Tyre, smoked rim, five chrome spokes, gold hub and gold brake caliper. Faces +z (or -z when `far`). */
function wheel(m: Mats, r: number, x: number, z: number, far: boolean) {
  const g = new THREE.Group();
  g.position.set(x, r, z);
  if (far) g.rotation.y = Math.PI;

  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.27, 48), m.tyre);
  tyre.rotation.x = Math.PI / 2;
  const wall = new THREE.Mesh(new THREE.TorusGeometry(r * 0.84, r * 0.15, 14, 48), m.tyre);
  wall.position.z = 0.11;
  const caliper = box(r * 0.34, r * 0.22, 0.05, m.gold, r * 0.38, r * 0.3, 0.1);
  caliper.rotation.z = -0.6;
  g.add(tyre, wall, caliper);

  const spin = new THREE.Group();
  spin.userData.spin = far ? 1 : -1;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.04, 48), m.rim);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = 0.12;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.68, 0.018, 8, 48), m.chrome);
  lip.position.z = 0.145;
  spin.add(disc, lip);
  for (let i = 0; i < 5; i++) {
    const spokeGeo = new THREE.BoxGeometry(r * 0.56, r * 0.13, 0.03);
    spokeGeo.translate(r * 0.3, 0, 0);
    const spoke = new THREE.Mesh(spokeGeo, m.chrome);
    spoke.rotation.z = (i * Math.PI * 2) / 5 + Math.PI / 2;
    spoke.position.z = 0.15;
    spin.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.05, 24), m.gold);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.17;
  spin.add(hub);
  g.add(spin);
  return g;
}

function wheels(m: Mats, r: number, xs: number[], track: number) {
  const g = new THREE.Group();
  for (const x of xs) {
    g.add(wheel(m, r, x, track / 2, false));
    g.add(wheel(m, r, x, -track / 2, true));
  }
  return g;
}

/** Thin glowing edge line along the bottom of the glass, both sides. */
function edgeLight(m: Mats, x0: number, x1: number, y: number, z: number) {
  const g = new THREE.Group();
  for (const s of [1, -1]) g.add(box(x1 - x0, 0.014, 0.014, m.edge, (x0 + x1) / 2, y, s * z));
  return g;
}

/** Gold livery stripe, both sides. */
function stripe(m: Mats, x0: number, x1: number, y: number, z: number, h = 0.045) {
  const g = new THREE.Group();
  for (const s of [1, -1]) g.add(box(x1 - x0, h, 0.012, m.gold, (x0 + x1) / 2, y, s * (z + 0.006)));
  return g;
}

/** Pair of lamps on the front (or back) face. */
function lamps(mat: THREE.Material, x: number, y: number, spread: number, w = 0.34, h = 0.07) {
  const g = new THREE.Group();
  for (const s of [1, -1]) g.add(box(0.06, h, w, mat, x, y, s * spread));
  return g;
}

/** Wrap-around lamp sliver on the side of the body, both sides. */
function sideLamp(mat: THREE.Material, x0: number, x1: number, y: number, h: number, z: number) {
  const g = new THREE.Group();
  for (const s of [1, -1]) g.add(box(x1 - x0, h, 0.012, mat, (x0 + x1) / 2, y, s * (z + 0.004)));
  return g;
}

/* ─── Vehicles ────────────────────────────────────────────────────── */

function sedan(m: Mats, t: Textures) {
  const W = 1.82;
  const R = 0.34;
  const body = new THREE.Shape();
  body.moveTo(-2.3, 0.3);
  body.absarc(-1.42, 0.32, 0.42, Math.PI, 0, true);
  body.absarc(1.42, 0.32, 0.42, Math.PI, 0, true);
  body.lineTo(2.28, 0.3);
  body.quadraticCurveTo(2.44, 0.32, 2.44, 0.5);
  body.lineTo(2.42, 0.6);
  body.quadraticCurveTo(2.36, 0.76, 2.05, 0.8);
  body.quadraticCurveTo(1.55, 0.86, 1.1, 0.95);
  body.lineTo(-1.7, 1.0);
  body.lineTo(-2.25, 0.97);
  body.quadraticCurveTo(-2.42, 0.95, -2.43, 0.75);
  body.lineTo(-2.43, 0.45);
  body.quadraticCurveTo(-2.43, 0.3, -2.3, 0.3);

  // greenhouse: raked screen, arched roof, sloping rear glass onto a short boot
  const glass = new THREE.Shape();
  glass.moveTo(1.14, 0.92);
  glass.lineTo(0.3, 1.38);
  glass.quadraticCurveTo(-0.3, 1.47, -0.9, 1.38);
  glass.quadraticCurveTo(-1.35, 1.25, -1.78, 0.97);
  glass.closePath();

  // thin painted roof skin over the top of the glass
  const roof = new THREE.Shape();
  roof.moveTo(0.36, 1.38);
  roof.quadraticCurveTo(-0.3, 1.5, -0.96, 1.38);
  roof.lineTo(-0.9, 1.35);
  roof.quadraticCurveTo(-0.3, 1.45, 0.3, 1.35);
  roof.closePath();

  const g = new THREE.Group();
  g.add(extrude(body, W, m.paint, 0.08));
  g.add(extrude(glass, 1.52, m.glass, 0.06));
  g.add(extrude(roof, 1.6, m.paint, 0.04));
  g.add(box(4.3, 0.22, W * 0.86, m.trim, 0, 0.32, 0));
  g.add(edgeLight(m, -1.75, 1.1, 0.97, 0.78));
  g.add(stripe(m, -2.3, 1.9, 0.76, W / 2, 0.035));
  g.add(stripe(m, -0.95, 0.95, 0.36, W / 2, 0.03));
  g.add(decal(t.emblem, 0.26, 0.26, -0.55, 0.64, W / 2));
  // door shut lines
  g.add(box(0.012, 0.5, 0.012, m.trim, -0.25, 0.62, W / 2 + 0.002));
  g.add(box(0.012, 0.5, 0.012, m.trim, 0.98, 0.62, W / 2 + 0.002));
  g.add(box(0.14, 0.022, 0.012, m.chrome, 0.62, 0.78, W / 2 + 0.004));
  g.add(box(0.14, 0.022, 0.012, m.chrome, -0.62, 0.8, W / 2 + 0.004));
  // lamps: slim headlights joined by a light bar, full-width tail bar
  g.add(lamps(m.lamp, 2.42, 0.66, 0.6, 0.36, 0.06));
  g.add(sideLamp(m.lamp, 2.02, 2.38, 0.67, 0.05, W / 2));
  g.add(sideLamp(m.tail, -2.42, -2.12, 0.82, 0.07, W / 2));
  g.add(box(0.04, 0.018, 1.0, m.lamp, 2.45, 0.68, 0));
  g.add(box(0.12, 0.1, 1.0, m.trim, 2.44, 0.42, 0)); // grille
  g.add(lamps(m.tail, -2.46, 0.78, 0.58, 0.46, 0.07));
  g.add(box(0.04, 0.02, 1.2, m.tail, -2.48, 0.78, 0));
  g.add(wheels(m, R, [-1.42, 1.42], W - 0.18));
  return { g, length: 4.9, height: 1.48, width: W, wheelRadius: R, lamp: new THREE.Vector3(2.48, 0.66, 0.6) };
}

function van(m: Mats, t: Textures, high: boolean) {
  const W = 1.88;
  const R = 0.35;
  const L = high ? 5.9 : 5.3;
  const rear = -L / 2;
  const front = L / 2;
  const top = high ? 2.42 : 2.08;
  const winTop = high ? 1.98 : 1.8;
  const rw = rear + 1.15; // rear axle
  const fw = front - 1.0; // front axle

  const body = new THREE.Shape();
  body.moveTo(rear + 0.12, 0.32);
  body.absarc(rw, 0.34, 0.45, Math.PI, 0, true);
  body.absarc(fw, 0.34, 0.45, Math.PI, 0, true);
  body.lineTo(front - 0.12, 0.32);
  body.quadraticCurveTo(front + 0.02, 0.34, front + 0.02, 0.55);
  body.lineTo(front, 0.9);
  body.quadraticCurveTo(front - 0.04, 1.03, front - 0.26, 1.06);
  body.lineTo(front - 0.76, 1.2);
  body.lineTo(front - 1.42, winTop + 0.08);
  body.quadraticCurveTo(front - 1.56, top, front - 1.84, top);
  body.lineTo(rear + 0.2, top);
  body.quadraticCurveTo(rear, top, rear - 0.01, top - 0.18);
  body.lineTo(rear - 0.02, 0.5);
  body.quadraticCurveTo(rear - 0.02, 0.32, rear + 0.12, 0.32);

  // side glass band, inset from the windscreen slope
  const glass = new THREE.Shape();
  glass.moveTo(rear + 0.18, 1.34);
  glass.lineTo(front - 0.88, 1.34);
  glass.lineTo(front - 1.38, winTop - 0.02);
  glass.lineTo(rear + 0.28, winTop - 0.02);
  glass.quadraticCurveTo(rear + 0.18, winTop - 0.02, rear + 0.18, winTop - 0.12);
  glass.closePath();

  const g = new THREE.Group();
  g.add(extrude(body, W, m.paint, 0.07));
  g.add(extrude(glass, W + 0.03, m.glass, 0.02));
  g.add(slopePanel([front - 0.76, 1.2], [front - 1.42, winTop + 0.08], W - 0.26, m.glass));
  g.add(box(L - 0.5, 0.22, W * 0.86, m.trim, 0, 0.32, 0));
  g.add(edgeLight(m, rear + 0.2, front - 0.9, 1.32, W / 2 + 0.02));
  g.add(stripe(m, rear, front - 0.42, 1.17, W / 2, 0.05));
  g.add(decal(t.wordmark, 1.7, 0.425, (rw + fw) / 2 + 0.05, 0.86, W / 2));
  // sliding door + front door shut lines, handle
  for (const x of [front - 1.6, front - 2.95]) g.add(box(0.012, 0.86, 0.012, m.trim, x, 0.74, W / 2 + 0.002));
  g.add(box(0.16, 0.024, 0.012, m.chrome, front - 2.78, 1.06, W / 2 + 0.004));
  g.add(box(0.07, 0.12, 0.05, m.trim, front - 1.5, 1.42, W / 2 + 0.05)); // mirror
  // nose
  g.add(lamps(m.lamp, front + 0.01, 0.98, 0.66, 0.34, 0.08));
  g.add(sideLamp(m.lamp, front - 0.3, front - 0.02, 0.98, 0.07, W / 2));
  g.add(sideLamp(m.tail, rear - 0.02, rear + 0.08, 1.05, 0.5, W / 2));
  g.add(box(0.04, 0.018, 0.96, m.lamp, front + 0.02, 1.0, 0));
  g.add(box(0.1, 0.22, 1.1, m.trim, front + 0.0, 0.68, 0)); // grille
  g.add(lamps(m.tail, rear - 0.03, 1.05, 0.82, 0.12, 0.5));
  if (high) for (const x of [-1.8, -0.6, 0.6, 1.6]) g.add(box(0.12, 0.04, 0.05, m.amber, x, top + 0.04, W / 2 - 0.1));
  g.add(wheels(m, R, [rw, fw], W - 0.16));
  return { g, length: L, height: top, width: W, wheelRadius: R, lamp: new THREE.Vector3(front + 0.04, 0.98, 0.66) };
}

function coach(m: Mats, t: Textures) {
  const W = 2.06;
  const R = 0.4;
  const rw = -1.95;
  const fw = 2.35;

  const body = new THREE.Shape();
  body.moveTo(-3.38, 0.34);
  body.absarc(rw, 0.38, 0.5, Math.PI, 0, true);
  body.absarc(fw, 0.38, 0.5, Math.PI, 0, true);
  body.lineTo(3.38, 0.34);
  body.quadraticCurveTo(3.52, 0.36, 3.52, 0.6);
  body.lineTo(3.5, 1.1);
  body.lineTo(3.32, 2.3);
  body.quadraticCurveTo(3.24, 2.64, 2.9, 2.64);
  body.lineTo(-3.25, 2.64);
  body.quadraticCurveTo(-3.5, 2.64, -3.5, 2.4);
  body.lineTo(-3.52, 0.6);
  body.quadraticCurveTo(-3.52, 0.34, -3.38, 0.34);

  const glass = new THREE.Shape();
  glass.moveTo(-3.32, 1.46);
  glass.lineTo(3.32, 1.46);
  glass.lineTo(3.2, 2.28);
  glass.lineTo(-3.24, 2.28);
  glass.quadraticCurveTo(-3.32, 2.28, -3.32, 2.2);
  glass.closePath();

  const g = new THREE.Group();
  g.add(extrude(body, W, m.paint, 0.08));
  g.add(extrude(glass, W + 0.03, m.glass, 0.02));
  g.add(slopePanel([3.5, 1.1], [3.32, 2.3], W - 0.24, m.glass, 0.08, 0.05));
  g.add(box(6.6, 0.24, W * 0.86, m.trim, 0, 0.34, 0));
  g.add(edgeLight(m, -3.3, 3.3, 1.44, W / 2 + 0.02));
  g.add(stripe(m, -3.52, 3.5, 1.33, W / 2, 0.05));
  g.add(decal(t.wordmark, 2.6, 0.65, 0.2, 0.98, W / 2));
  // luggage bays
  for (const x of [-1.1, 0.3, 1.6]) g.add(box(0.012, 0.6, 0.012, m.trim, x, 0.88, W / 2 + 0.002));
  // mirror arm reaching forward + head
  const arm = box(0.5, 0.04, 0.04, m.trim, 3.66, 2.42, W / 2 - 0.15);
  arm.rotation.z = -0.4;
  g.add(arm, box(0.08, 0.36, 0.14, m.trim, 3.88, 2.18, W / 2 - 0.1));
  // roof markers, nose, tail
  for (const x of [-2.6, -0.8, 1.0, 2.6]) g.add(box(0.14, 0.04, 0.05, m.amber, x, 2.68, W / 2 - 0.12));
  g.add(lamps(m.lamp, 3.52, 0.72, 0.72, 0.36, 0.1));
  g.add(sideLamp(m.lamp, 3.28, 3.5, 0.72, 0.09, W / 2));
  g.add(sideLamp(m.tail, -3.52, -3.42, 0.95, 0.5, W / 2));
  g.add(box(0.04, 0.02, 1.1, m.lamp, 3.53, 0.78, 0));
  g.add(box(0.08, 0.26, 1.0, m.trim, 3.52, 0.48, 0));
  g.add(lamps(m.tail, -3.54, 0.95, 0.88, 0.14, 0.5));
  g.add(wheels(m, R, [rw, fw], W - 0.18));
  return { g, length: 7.2, height: 2.68, width: W, wheelRadius: R, lamp: new THREE.Vector3(3.56, 0.72, 0.72) };
}

function courier(m: Mats, t: Textures) {
  const W = 1.9;
  const R = 0.36;
  const rw = -1.7;
  const fw = 1.9;

  const cab = new THREE.Shape();
  cab.moveTo(1.05, 0.34);
  cab.absarc(fw, 0.36, 0.45, Math.PI, 0, true);
  cab.lineTo(2.55, 0.34);
  cab.quadraticCurveTo(2.7, 0.36, 2.7, 0.58);
  cab.lineTo(2.68, 0.95);
  cab.quadraticCurveTo(2.64, 1.06, 2.45, 1.08);
  cab.lineTo(2.1, 1.2);
  cab.lineTo(1.6, 2.0);
  cab.quadraticCurveTo(1.48, 2.14, 1.25, 2.14);
  cab.lineTo(1.05, 2.14);
  cab.closePath();

  const cabGlass = new THREE.Shape();
  cabGlass.moveTo(1.16, 1.3);
  cabGlass.lineTo(1.98, 1.3);
  cabGlass.lineTo(1.54, 1.97);
  cabGlass.lineTo(1.16, 1.97);
  cabGlass.closePath();

  const cargo = new THREE.Shape();
  cargo.moveTo(-2.62, 0.9);
  cargo.lineTo(0.95, 0.9);
  cargo.lineTo(0.95, 2.62);
  cargo.lineTo(-2.62, 2.62);
  cargo.closePath();

  const g = new THREE.Group();
  g.add(extrude(cab, W, m.paint, 0.07));
  g.add(extrude(cabGlass, W + 0.03, m.glass, 0.02));
  g.add(slopePanel([2.1, 1.2], [1.6, 2.0], W - 0.26, m.glass));
  g.add(extrude(cargo, W + 0.08, m.paint, 0.08));
  // chassis rail and mudguard under the box
  g.add(box(3.7, 0.32, W * 0.7, m.trim, -0.85, 0.66, 0));
  for (const s of [1, -1]) g.add(box(1.05, 0.06, 0.34, m.trim, rw, 0.84, s * (W / 2 - 0.12)));
  g.add(edgeLight(m, 1.16, 1.98, 1.28, W / 2 + 0.02));
  g.add(stripe(m, -2.68, 1.0, 1.06, W / 2 + 0.04, 0.06));
  g.add(stripe(m, 1.05, 2.4, 1.12, W / 2, 0.045));
  g.add(decal(t.courier, 3.0, 0.75, -0.85, 1.86, W / 2 + 0.04));
  // box panel seams + rear door edge
  for (const x of [-1.8, 0.1]) g.add(box(0.012, 1.68, 0.012, m.trim, x, 1.76, W / 2 + 0.045));
  g.add(box(0.012, 0.8, 0.012, m.trim, 1.98, 0.78, W / 2 + 0.002));
  g.add(box(0.06, 0.12, 0.05, m.trim, 1.62, 1.42, W / 2 + 0.05));
  g.add(lamps(m.lamp, 2.69, 0.98, 0.66, 0.32, 0.08));
  g.add(sideLamp(m.lamp, 2.42, 2.67, 0.98, 0.07, W / 2));
  g.add(sideLamp(m.tail, -2.62, -2.52, 0.66, 0.26, W / 2));
  g.add(box(0.1, 0.2, 1.1, m.trim, 2.69, 0.68, 0));
  g.add(lamps(m.tail, -2.66, 0.66, 0.78, 0.14, 0.26));
  g.add(wheels(m, R, [rw, fw], W - 0.16));
  return { g, length: 5.4, height: 2.66, width: W, wheelRadius: R, lamp: new THREE.Vector3(2.72, 0.98, 0.66) };
}

/**
 * Pearl-white paint: bright at the crown, cooling toward the sills (the same
 * falloff as the SVG scene's body gradient), so flat body sides still read as
 * curved metal under the lights.
 */
function pearlShade(paint: THREE.MeshPhysicalMaterial, height: number) {
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.uBodyHeight = { value: height };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBodyHeight;\nvarying float vBodyH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyH = position.y / uBodyHeight;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBodyH;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.46, 0.48, 0.52), vec3(1.0), smoothstep(0.12, 0.72, vBodyH));',
      );
  };
}

/* ─── Factory ─────────────────────────────────────────────────────── */

type Textures = { emblem: THREE.Texture; wordmark: THREE.Texture; courier: THREE.Texture };

export function buildVehicle(kind: VehicleKind): BuiltVehicle {
  const m = makeMaterials();
  const t: Textures = { emblem: emblemTexture(), wordmark: wordmarkTexture(), courier: wordmarkTexture('COURIER') };
  const built =
    kind === 'sedan' ? sedan(m, t)
    : kind === 'van' ? van(m, t, false)
    : kind === 'highvan' ? van(m, t, true)
    : kind === 'coach' ? coach(m, t)
    : courier(m, t);

  // centre the vehicle over the origin
  built.g.position.x = 0;
  pearlShade(m.paint, built.height);
  return {
    group: built.g,
    length: built.length,
    height: built.height,
    width: built.width,
    wheelRadius: built.wheelRadius,
    lamp: built.lamp,
    dispose() {
      const shared: THREE.Material[] = Object.values(m);
      built.g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          const mat = mesh.material as THREE.Material;
          if (!shared.includes(mat)) mat.dispose(); // decal materials
        }
      });
      Object.values(m).forEach((mat) => mat.dispose());
      Object.values(t).forEach((tex) => tex.dispose());
    },
  };
}
