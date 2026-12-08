import * as THREE from 'three';
import type { VehicleType } from '@/types/booking';
import { getBadgeTexture, getLiveryTexture } from './brandTextures';

/*
 * Procedural White Wheels fleet models (Three.js), shared by the 3D orbit view
 * on the landing showroom. Nose points to -z; units are metres.
 */

/** Walkable space inside each cabin (model coordinates; the nose points to -z). */
interface CabinBounds {
  eyeY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
}

export function cabinBoundsFor(type: VehicleType): CabinBounds | null {
  switch (type) {
    case 'car':
      return { eyeY: 1.12, minX: -0.42, maxX: 0.42, minZ: -0.42, maxZ: 0.6, startZ: 0.55 };
    case 'bus_hiace':
      return { eyeY: 1.5, minX: -0.7, maxX: 0.7, minZ: -2.2, maxZ: 1.9, startZ: 1.6 };
    case 'bus_hiace_18':
      return { eyeY: 1.64, minX: -0.7, maxX: 0.7, minZ: -2.2, maxZ: 1.95, startZ: 1.65 };
    case 'bus_coaster':
      return { eyeY: 1.82, minX: -0.75, maxX: 0.75, minZ: -3.1, maxZ: 2.95, startZ: 2.6 };
    default:
      return null;
  }
}

/** Data the showroom needs to restyle a model without rebuilding it. */
interface VehicleRig {
  seats: THREE.Group[];
  seatMats: {
    idle: THREE.Material;
    active: THREE.Material;
    idleAccent: THREE.Material;
    activeAccent: THREE.Material;
  };
  /** Materials that fade out when the camera is inside, so the cabin is visible. */
  fade: { mat: THREE.Material; cabinOpacity: number; exteriorOpacity: number; alwaysTransparent: boolean }[];
}

export function setOccupancy(root: THREE.Group, occupied: number) {
  const rig = root.userData.rig as VehicleRig;
  rig.seats.forEach((seat, idx) => {
    const active = idx < occupied;
    seat.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material =
        o.userData.part === 'accent'
          ? active ? rig.seatMats.activeAccent : rig.seatMats.idleAccent
          : active ? rig.seatMats.active : rig.seatMats.idle;
    });
  });
}

export function setCabinView(root: THREE.Group, cabin: boolean) {
  const rig = root.userData.rig as VehicleRig;
  for (const f of rig.fade) {
    const transparent = f.alwaysTransparent || cabin;
    if (f.mat.transparent !== transparent) {
      f.mat.transparent = transparent;
      f.mat.needsUpdate = true;
    }
    f.mat.opacity = cabin ? f.cabinOpacity : f.exteriorOpacity;
    f.mat.depthWrite = !cabin && !f.alwaysTransparent;
  }
}

/** Frees every geometry, material and per-model texture (brand textures are shared and kept). */
export function disposeModel(root: THREE.Object3D) {
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    }
  });
  const rig = root.userData.rig as VehicleRig | undefined;
  if (rig) Object.values(rig.seatMats).forEach((m) => mats.add(m));
  mats.forEach((m) => {
    const map = (m as THREE.MeshStandardMaterial).map;
    if (map && !map.userData.shared) map.dispose();
    m.dispose();
  });
}

function decalMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.3,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

/** Round emblem badge. `facing` is the direction the badge looks (front = -z, rear = +z). */
function addBadge(
  root: THREE.Group,
  mat: THREE.Material,
  r: number,
  pos: [number, number, number],
  facing: 'front' | 'rear'
) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), mat);
  m.position.set(...pos);
  if (facing === 'front') m.rotation.y = Math.PI;
  root.add(m);
}

/** "White Wheels" livery on both flanks, readable from either side. */
function addSideLivery(
  root: THREE.Group,
  mat: THREE.Material,
  halfWidth: number,
  y: number,
  z: number,
  length: number
) {
  const geo = new THREE.PlaneGeometry(length, length / 4);
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(side === 1 ? geo : geo.clone(), mat);
    m.rotation.y = side * (Math.PI / 2);
    m.position.set(side * halfWidth, y, z);
    root.add(m);
  }
}
/**
 * Generates a soft dark contact shadow underneath the vehicle on the showroom turntable.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 256, 20, 128, 256, 230);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds a realistic multi-spoke alloy wheel with tire sidewall, ventilated brake disc,
 * gold brake caliper, and White Wheels center cap.
 */
function buildAlloyWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  alloyMat: THREE.Material,
  goldMat: THREE.Material
) {
  const wheel = new THREE.Group();

  // Tire tread & rounded sidewall
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 36),
    tireMat
  );
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);

  // Outer alloy barrel ring
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.012, 32),
    alloyMat
  );
  barrel.rotation.z = Math.PI / 2;
  wheel.add(barrel);

  // Dark inner recess behind spokes
  const recess = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.016, 24),
    new THREE.MeshStandardMaterial({ color: '#0d0e13', roughness: 0.7, metalness: 0.5 })
  );
  recess.rotation.z = Math.PI / 2;
  wheel.add(recess);

  // Ventilated steel brake disc + gold caliper
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width * 0.55, 24),
    new THREE.MeshStandardMaterial({ color: '#8e96a8', metalness: 0.9, roughness: 0.25 })
  );
  disc.rotation.z = Math.PI / 2;
  wheel.add(disc);

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.68, radius * 0.24, radius * 0.16),
    goldMat
  );
  caliper.position.set(0, radius * 0.26, -radius * 0.28);
  wheel.add(caliper);

  // 5 sculpted twin alloy spokes on both sides
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, radius * 0.56, radius * 0.085),
        alloyMat
      );
      spoke.position.set(
        side * (width / 2 + 0.008),
        Math.cos(angle) * radius * 0.3,
        Math.sin(angle) * radius * 0.3
      );
      spoke.rotation.x = -angle;
      wheel.add(spoke);
    }
  }

  // Gold center hub cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width + 0.032, 18),
    goldMat
  );
  cap.rotation.z = Math.PI / 2;
  wheel.add(cap);

  return wheel;
}

function createSeatMaterials(): VehicleRig['seatMats'] {
  return {
    idle: new THREE.MeshStandardMaterial({ color: '#181b22', roughness: 0.52, metalness: 0.18 }),
    active: new THREE.MeshStandardMaterial({
      color: '#3d2a0d',
      emissive: '#FAAC18',
      emissiveIntensity: 0.42,
      roughness: 0.52,
      metalness: 0.18,
    }),
    idleAccent: new THREE.MeshStandardMaterial({ color: '#252934', roughness: 0.45, metalness: 0.35 }),
    activeAccent: new THREE.MeshStandardMaterial({ color: '#FAAC18', roughness: 0.45, metalness: 0.35 }),
  };
}

/**
 * Builds a contoured leather cabin seat. Materials are shared and swapped by
 * setOccupancy(), so the passenger slider never rebuilds geometry.
 */
function buildSculptedSeat(mats: VehicleRig['seatMats']) {
  const seatGroup = new THREE.Group();
  const seatMat = mats.idle;
  const bolsterMat = mats.idleAccent;

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.44), seatMat);
  cushion.position.set(0, 0.24, 0);
  seatGroup.add(cushion);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.1), seatMat);
  backrest.position.set(0, 0.53, 0.18);
  backrest.rotation.x = -0.14;
  seatGroup.add(backrest);

  // Subtle shoulder bolster accent bar
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.11), bolsterMat);
  accent.userData.part = 'accent';
  accent.position.set(0, 0.72, 0.21);
  seatGroup.add(accent);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.085), seatMat);
  headrest.position.set(0, 0.85, 0.22);
  seatGroup.add(headrest);

  return seatGroup;
}

/**
 * Helper: extrudes a 2D side-profile Shape along the X-axis (vehicle width)
 * centered at x = 0 with smooth automotive bevels.
 */
function extrudeCenteredProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.08,
  bevelThickness = 0.08
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  // Rotate so 2D X -> -Z (front-to-back) and extrude depth -> X (left-to-right)
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  return geo;
}

export function createVehicleModel(type: VehicleType): THREE.Group {
  const root = new THREE.Group();
  const seatMats = createSeatMaterials();
  const seats: THREE.Group[] = [];

  // Clearcoat paint: pearl white like the fleet photos (the courier bike stays graphite)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: type === 'bike' ? '#1f232d' : '#ECEAE4',
    metalness: type === 'bike' ? 0.85 : 0.3,
    roughness: type === 'bike' ? 0.16 : 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  // White Wheels branding: round emblem badges + side livery
  const badgeMat = decalMaterial(getBadgeTexture());
  const liveryMat = decalMaterial(getLiveryTexture());

  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: '#FAAC18',
    metalness: 0.85,
    roughness: 0.18,
    clearcoat: 0.8,
    emissive: '#FAAC18',
    emissiveIntensity: 0.2,
  });

  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: '#181a20',
    metalness: 0.92,
    roughness: 0.18,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0a101b',
    metalness: 0.1,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
  });

  const tireMat = new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.82 });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#c8d0de',
    metalness: 0.95,
    roughness: 0.14,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fff8e7' });
  const drlGoldMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
  const taillightMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#101218', roughness: 0.85 });

  if (type === 'car') {
    // =========================================
    // TOYOTA CAMRY — SCULPTED FASTBACK SEDAN
    // =========================================
    const bodyShape = new THREE.Shape();
    // Side silhouette: x = -2.35 (rear) to +2.35 (front)
    bodyShape.moveTo(-2.25, 0.34);
    bodyShape.lineTo(2.22, 0.34);
    bodyShape.quadraticCurveTo(2.42, 0.42, 2.38, 0.68); // front bumper nose
    bodyShape.quadraticCurveTo(2.25, 0.88, 1.35, 0.94); // sculpted hood
    bodyShape.lineTo(0.68, 1.36); // raked windshield
    bodyShape.quadraticCurveTo(0.05, 1.44, -0.78, 1.36); // fastback roof arc
    bodyShape.lineTo(-1.58, 0.98); // sloped rear glass
    bodyShape.lineTo(-2.18, 0.94); // trunk deck
    bodyShape.quadraticCurveTo(-2.36, 0.86, -2.32, 0.46); // rear bumper
    bodyShape.closePath();

    const bodyGeo = extrudeCenteredProfile(bodyShape, 1.72, 0.1, 0.1);
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    root.add(bodyMesh);

    // Sculpted tinted greenhouse glass overlay (slightly wider to sit flush)
    const glassShape = new THREE.Shape();
    glassShape.moveTo(-1.48, 0.97);
    glassShape.lineTo(1.22, 0.95);
    glassShape.lineTo(0.66, 1.33);
    glassShape.quadraticCurveTo(0.04, 1.4, -0.74, 1.33);
    glassShape.closePath();
    const glassGeo = extrudeCenteredProfile(glassShape, 1.78, 0.04, 0.04);
    root.add(new THREE.Mesh(glassGeo, glassMat));

    // Front dark grille + horizontal gold accent slat
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.08), darkChromeMat);
    grille.position.set(0, 0.56, -2.44);
    root.add(grille);

    const grilleAccent = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.03, 0.09), goldTrimMat);
    grilleAccent.position.set(0, 0.62, -2.45);
    root.add(grilleAccent);

    // Sleek LED headlights + DRL blades + full-width rear crimson lightbar
    for (const side of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.12), headlightMat);
      hl.position.set(side, 0.74, -2.38);
      hl.rotation.y = side > 0 ? -0.18 : 0.18;
      root.add(hl);

      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.13), drlGoldMat);
      drl.position.set(side, 0.68, -2.39);
      drl.rotation.y = side > 0 ? -0.18 : 0.18;
      root.add(drl);

      // Side mirrors
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), paintMat);
      mirror.position.set(side * 1.48, 0.98, -0.82);
      root.add(mirror);
    }

    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.08), taillightMat);
    tailBar.position.set(0, 0.84, 2.34);
    root.add(tailBar);

    // White Wheels badges on grille + boot lid, livery across both doors
    addBadge(root, badgeMat, 0.11, [0, 0.55, -2.53], 'front');
    addBadge(root, badgeMat, 0.1, [0, 0.66, 2.46], 'rear');
    addSideLivery(root, liveryMat, 0.965, 0.66, 0.05, 1.5);

    // Signature gold lower rocker trim
    for (const side of [-0.94, 0.94]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 2.15), goldTrimMat);
      trim.position.set(side, 0.36, 0);
      root.add(trim);
    }

    // 4 Multi-spoke alloy wheels
    const wheelCoords: [number, number][] = [
      [-0.92, -1.42],
      [0.92, -1.42],
      [-0.92, 1.42],
      [0.92, 1.42],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = buildAlloyWheel(0.36, 0.24, tireMat, alloyMat, goldTrimMat);
      w.position.set(wx, 0.36, wz);
      root.add(w);
    }

    // Interior cabin floor + 4 sculpted seats
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 2.05), floorMat);
    cabinFloor.position.set(0, 0.42, 0.12);
    root.add(cabinFloor);

    const seatCoords: [number, number][] = [
      [-0.4, -0.35],
      [0.4, -0.35],
      [-0.4, 0.56],
      [0.4, 0.56],
    ];
    seatCoords.forEach(([sx, sz]) => {
      const seat = buildSculptedSeat(seatMats);
      seat.position.set(sx, 0.36, sz);
      root.add(seat);
      seats.push(seat);
    });
  } else if (type === 'bus_hiace' || type === 'bus_hiace_18') {
    // =========================================
    // TOYOTA HIACE — 14-SEATER & 18-SEATER HIGH-ROOF
    // =========================================
    const isHighRoof = type === 'bus_hiace_18';
    const roofY = isHighRoof ? 2.28 : 2.02;

    const vanShape = new THREE.Shape();
    vanShape.moveTo(-2.65, 0.42);
    vanShape.lineTo(2.58, 0.42);
    vanShape.quadraticCurveTo(2.8, 0.54, 2.76, 1.06); // aerodynamic van nose
    vanShape.lineTo(2.2, roofY - 0.14); // raked front windshield
    vanShape.quadraticCurveTo(2.05, roofY, 1.75, roofY); // roof crown
    vanShape.lineTo(-2.45, roofY);
    vanShape.quadraticCurveTo(-2.72, roofY, -2.72, roofY - 0.26); // rear top corner
    vanShape.lineTo(-2.72, 0.55);
    vanShape.closePath();

    root.add(new THREE.Mesh(extrudeCenteredProfile(vanShape, 1.88, 0.09, 0.09), paintMat));

    // Panoramic tinted side & front windows
    const winShape = new THREE.Shape();
    winShape.moveTo(-2.52, 1.24);
    winShape.lineTo(2.52, 1.24);
    winShape.lineTo(2.14, roofY - 0.18);
    winShape.lineTo(-2.52, roofY - 0.18);
    winShape.closePath();
    root.add(new THREE.Mesh(extrudeCenteredProfile(winShape, 1.94, 0.03, 0.03), glassMat));

    // Gold signature beltline stripe
    for (const side of [-1.02, 1.02]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 5.18), goldTrimMat);
      strip.position.set(side, 1.18, 0.02);
      root.add(strip);
    }

    addBadge(root, badgeMat, 0.13, [0, 0.72, -2.91], 'front');
    addBadge(root, badgeMat, 0.15, [0, 1.0, 2.83], 'rear');
    addSideLivery(root, liveryMat, 1.035, 0.86, 0, 2.4);

    // Front grille + headlights + vertical rear taillights
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.08), darkChromeMat);
    grille.position.set(0, 0.72, -2.84);
    root.add(grille);

    for (const side of [-0.74, 0.74]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.1), headlightMat);
      hl.position.set(side, 0.86, -2.82);
      root.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.08), taillightMat);
      tl.position.set(side * 1.18, 1.04, 2.76);
      root.add(tl);

      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.12), darkChromeMat);
      mirror.position.set(side * 1.48, 1.38, -2.18);
      root.add(mirror);
    }

    // 4 Alloy Wheels
    const wheelCoords: [number, number][] = [
      [-0.98, -1.78],
      [0.98, -1.78],
      [-0.98, 1.72],
      [0.98, 1.72],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = buildAlloyWheel(0.4, 0.26, tireMat, alloyMat, goldTrimMat);
      w.position.set(wx, 0.4, wz);
      root.add(w);
    }

    // Cabin seats (14 or 18)
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.06, 4.72), floorMat);
    cabinFloor.position.set(0, 0.56, 0.1);
    root.add(cabinFloor);

    const maxSeats = isHighRoof ? 18 : 14;
    const rows = isHighRoof ? 6 : 5;
    let seatIdx = 0;
    const cols = [-0.62, -0.14, 0.58];
    for (let row = 0; row < rows; row++) {
      for (const cx of cols) {
        if (seatIdx >= maxSeats) break;
        const seat = buildSculptedSeat(seatMats);
        seat.scale.setScalar(0.84);
        seat.position.set(cx, 0.5, -1.72 + row * 0.74);
        root.add(seat);
        seats.push(seat);
        seatIdx++;
      }
    }
  } else if (type === 'bus_coaster') {
    // =========================================
    // TOYOTA COASTER — 28-SEATER LUXURY COACH
    // =========================================
    const coachShape = new THREE.Shape();
    coachShape.moveTo(-3.45, 0.48);
    coachShape.lineTo(3.42, 0.48);
    coachShape.quadraticCurveTo(3.64, 0.62, 3.58, 1.28);
    coachShape.lineTo(3.22, 2.38);
    coachShape.quadraticCurveTo(3.08, 2.54, 2.72, 2.54);
    coachShape.lineTo(-3.24, 2.54);
    coachShape.quadraticCurveTo(-3.55, 2.54, -3.55, 2.26);
    coachShape.lineTo(-3.55, 0.62);
    coachShape.closePath();

    root.add(new THREE.Mesh(extrudeCenteredProfile(coachShape, 2.08, 0.1, 0.1), paintMat));

    // Wrap-around tinted coach windows
    const winShape = new THREE.Shape();
    winShape.moveTo(-3.36, 1.42);
    winShape.lineTo(3.38, 1.42);
    winShape.lineTo(3.12, 2.34);
    winShape.lineTo(-3.36, 2.34);
    winShape.closePath();
    root.add(new THREE.Mesh(extrudeCenteredProfile(winShape, 2.15, 0.03, 0.03), glassMat));

    // Aerodynamic roof HVAC unit
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 2.25), paintMat);
    hvac.position.set(0, 2.7, -0.2);
    root.add(hvac);

    // Signature gold coach livery stripe
    for (const side of [-1.14, 1.14]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 6.7), goldTrimMat);
      strip.position.set(side, 1.36, 0);
      root.add(strip);
    }

    addBadge(root, badgeMat, 0.15, [0, 1.14, -3.74], 'front');
    addBadge(root, badgeMat, 0.17, [0, 1.6, 3.67], 'rear');
    addSideLivery(root, liveryMat, 1.15, 0.92, -0.06, 3.2);

    // Front grille + headlights + rear taillights
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 0.08), darkChromeMat);
    grille.position.set(0, 0.78, -3.66);
    root.add(grille);

    for (const side of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.1), headlightMat);
      hl.position.set(side, 0.9, -3.64);
      root.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.08), taillightMat);
      tl.position.set(side * 1.12, 1.16, 3.6);
      root.add(tl);
    }

    // 4 Heavy-duty Alloy Coach Wheels
    const wheelCoords: [number, number][] = [
      [-1.06, -2.28],
      [1.06, -2.28],
      [-1.06, 2.16],
      [1.06, 2.16],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = buildAlloyWheel(0.46, 0.28, tireMat, alloyMat, goldTrimMat);
      w.position.set(wx, 0.46, wz);
      root.add(w);
    }

    // 28 Coach Seats (9 rows x 3 + 1)
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.06, 6.2), floorMat);
    cabinFloor.position.set(0, 0.66, 0.1);
    root.add(cabinFloor);

    let seatIdx = 0;
    const cols = [-0.68, -0.22, 0.62];
    for (let row = 0; row < 10; row++) {
      for (const cx of cols) {
        if (seatIdx >= 28) break;
        const seat = buildSculptedSeat(seatMats);
        seat.scale.setScalar(0.78);
        seat.position.set(cx, 0.6, -2.55 + row * 0.58);
        root.add(seat);
        seats.push(seat);
        seatIdx++;
      }
    }
  } else {
    // =========================================
    // COURIER DISPATCH BIKE — ESCROW PARCEL EDITION
    // =========================================
    // Sculpted frame & fairing
    const frameShape = new THREE.Shape();
    frameShape.moveTo(-0.85, 0.62);
    frameShape.lineTo(0.48, 0.54);
    frameShape.lineTo(0.85, 1.08);
    frameShape.lineTo(0.45, 1.18);
    frameShape.lineTo(-0.08, 0.92);
    frameShape.lineTo(-0.85, 0.92);
    frameShape.closePath();
    root.add(new THREE.Mesh(extrudeCenteredProfile(frameShape, 0.3, 0.05, 0.05), paintMat));

    // Tapered metallic gold fuel tank
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 16), goldTrimMat);
    tank.rotation.x = Math.PI / 2 + 0.18;
    tank.position.set(0, 1.06, -0.22);
    root.add(tank);

    // Twin front suspension forks + handlebar
    for (const side of [-0.12, 0.12]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 12), alloyMat);
      fork.position.set(side, 0.82, -0.74);
      fork.rotation.x = 0.34;
      root.add(fork);
    }

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 12), darkChromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.24, -0.58);
    root.add(handlebar);

    // Exhaust muffler
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.78, 14), alloyMat);
    exhaust.rotation.x = Math.PI / 2 - 0.12;
    exhaust.position.set(0.22, 0.5, 0.42);
    root.add(exhaust);

    // Sleek beveled Escrow Cargo Box with glowing gold security seal
    const cargoShape = new THREE.Shape();
    cargoShape.moveTo(-0.3, 0);
    cargoShape.lineTo(0.3, 0);
    cargoShape.lineTo(0.28, 0.54);
    cargoShape.lineTo(-0.28, 0.54);
    cargoShape.closePath();
    const cargoGeo = extrudeCenteredProfile(cargoShape, 0.56, 0.04, 0.04);
    const cargoMesh = new THREE.Mesh(cargoGeo, paintMat);
    cargoMesh.position.set(0, 0.92, 0.72);
    root.add(cargoMesh);

    const cargoBand = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.65), goldTrimMat);
    cargoBand.position.set(0, 1.24, 0.72);
    root.add(cargoBand);

    // Branded cargo box: livery on both sides, emblem on the back door
    addSideLivery(root, liveryMat, 0.325, 1.06, 0.72, 0.56);
    addBadge(root, badgeMat, 0.09, [0, 1.13, 1.075], 'rear');

    // Round LED headlamp & crimson taillight
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 22), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 1.1, -0.86);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), taillightMat);
    tl.position.set(0, 0.98, 1.06);
    root.add(tl);

    // 2 Multi-Spoke Wheels
    const frontWheel = buildAlloyWheel(0.38, 0.14, tireMat, alloyMat, goldTrimMat);
    frontWheel.position.set(0, 0.38, -0.94);
    const rearWheel = buildAlloyWheel(0.38, 0.16, tireMat, alloyMat, goldTrimMat);
    rearWheel.position.set(0, 0.38, 0.78);
    root.add(frontWheel, rearWheel);
  }

  // Ground contact shadow plane right beneath tires
  const shadowLen =
    type === 'bus_coaster' ? 8.4 : type === 'bus_hiace' || type === 'bus_hiace_18' ? 6.6 : type === 'bike' ? 2.8 : 5.6;
  const shadowWidth = type === 'bike' ? 1.4 : 2.9;
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowWidth, shadowLen),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.012;
  root.add(shadowMesh);

  const rig: VehicleRig = {
    seats,
    seatMats,
    fade: [
      { mat: paintMat, cabinOpacity: 0.18, exteriorOpacity: 1, alwaysTransparent: false },
      { mat: glassMat, cabinOpacity: 0.14, exteriorOpacity: 0.78, alwaysTransparent: true },
      { mat: badgeMat, cabinOpacity: 0.12, exteriorOpacity: 1, alwaysTransparent: true },
      { mat: liveryMat, cabinOpacity: 0.12, exteriorOpacity: 1, alwaysTransparent: true },
    ],
  };
  root.userData.rig = rig;
  return root;
}
