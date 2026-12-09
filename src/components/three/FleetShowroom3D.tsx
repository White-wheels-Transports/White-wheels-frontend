'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useRouter } from 'next/navigation';
import { FLEET, type VehicleType } from '@/types/booking';
import { useBookingStore } from '@/store/booking';

type CameraMode = 'exterior' | 'cabin';

interface FleetShowroom3DProps {
  initialVehicle?: VehicleType;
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

/**
 * Builds a contoured leather cabin seat that illuminates in warm gold when occupied.
 */
function buildSculptedSeat(isActive: boolean) {
  const seatGroup = new THREE.Group();
  const seatMat = new THREE.MeshStandardMaterial({
    color: isActive ? '#3d2a0d' : '#181b22',
    emissive: isActive ? '#FAAC18' : '#000000',
    emissiveIntensity: isActive ? 0.42 : 0,
    roughness: 0.52,
    metalness: 0.18,
  });

  const bolsterMat = new THREE.MeshStandardMaterial({
    color: isActive ? '#FAAC18' : '#252934',
    roughness: 0.45,
    metalness: 0.35,
  });

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.44), seatMat);
  cushion.position.set(0, 0.24, 0);
  seatGroup.add(cushion);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.1), seatMat);
  backrest.position.set(0, 0.53, 0.18);
  backrest.rotation.x = -0.14;
  seatGroup.add(backrest);

  // Subtle shoulder bolster accent bar
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.11), bolsterMat);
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

function createVehicleModel(
  type: VehicleType,
  occupiedSeats: number,
  cameraMode: CameraMode
): THREE.Group {
  const root = new THREE.Group();

  // Metallic clearcoat automotive paint (pearl titanium-obsidian)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: type === 'bike' ? '#1f232d' : '#262b36',
    metalness: 0.85,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: cameraMode === 'cabin',
    opacity: cameraMode === 'cabin' ? 0.18 : 1,
  });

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
    opacity: cameraMode === 'cabin' ? 0.14 : 0.78,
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
    seatCoords.forEach(([sx, sz], idx) => {
      const seat = buildSculptedSeat(idx < occupiedSeats);
      seat.position.set(sx, 0.36, sz);
      root.add(seat);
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
        const seat = buildSculptedSeat(seatIdx < occupiedSeats);
        seat.scale.setScalar(0.84);
        seat.position.set(cx, 0.5, -1.72 + row * 0.74);
        root.add(seat);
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
        const seat = buildSculptedSeat(seatIdx < occupiedSeats);
        seat.scale.setScalar(0.78);
        seat.position.set(cx, 0.6, -2.55 + row * 0.58);
        root.add(seat);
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

  return root;
}

export function FleetShowroom3D({ initialVehicle = 'car' }: FleetShowroom3DProps) {
  const router = useRouter();
  const setField = useBookingStore((s) => s.setField);

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>(initialVehicle);
  const [cameraMode, setCameraMode] = useState<CameraMode>('exterior');
  const [groupSize, setGroupSize] = useState<number>(4);

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const vehicleGroupRef = useRef<THREE.Group | null>(null);
  const targetCameraPos = useRef(new THREE.Vector3(4.6, 2.2, 5.2));
  const targetLookAt = useRef(new THREE.Vector3(0, 0.85, 0));
  const orbitRef = useRef({ theta: 0.68, phi: 1.2, dragging: false, lastX: 0, lastY: 0 });

  const currentFleetInfo = FLEET.find((f) => f.type === selectedVehicle) ?? FLEET[0];

  const handleGroupSizeChange = (size: number) => {
    setGroupSize(size);
    if (size <= 4) {
      setSelectedVehicle('car');
    } else if (size <= 14) {
      setSelectedVehicle('bus_hiace');
    } else if (size <= 18) {
      setSelectedVehicle('bus_hiace_18');
    } else {
      setSelectedVehicle('bus_coaster');
    }
  };

  const handleSelectVehicle = (type: VehicleType) => {
    setSelectedVehicle(type);
    if (type === 'bike') {
      setCameraMode('exterior');
      setGroupSize(1);
    } else {
      const info = FLEET.find((f) => f.type === type);
      if (info && groupSize > info.maxCapacity) {
        setGroupSize(info.maxCapacity);
      } else if (type === 'bus_hiace' && groupSize <= 4) {
        setGroupSize(10);
      } else if (type === 'bus_hiace_18' && groupSize <= 14) {
        setGroupSize(16);
      } else if (type === 'bus_coaster' && groupSize <= 18) {
        setGroupSize(24);
      }
    }
  };

  const handleReserveClick = () => {
    if (selectedVehicle === 'bike') {
      router.push('/courier');
      return;
    }
    setField('bookingType', 'ride');
    setField('groupSize', groupSize);
    setField('fleet', { [selectedVehicle]: 1 });
    router.push('/bookings/new');
  };

  // Initialize HDRI Showroom Stage
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#09090d', 0.036);
    scene.fog = fog;
    scene.background = new THREE.Color('#09090d');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(4.6, 2.2, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    container.appendChild(renderer.domElement);

    // HDRI Studio Reflections (real clearcoat sheen on curved automotive panels)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.85;

    // Showroom studio lights
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#181a24', 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff6e8', 2.8);
    keyLight.position.set(6, 11, 6);
    scene.add(keyLight);

    const rimGoldLight = new THREE.SpotLight('#FAAC18', 36, 30, Math.PI / 2.5, 0.6, 1.1);
    rimGoldLight.position.set(-5.5, 6.5, -6.5);
    scene.add(rimGoldLight);

    // Reflective circular showroom turntable
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0e1016',
      roughness: 0.22,
      metalness: 0.78,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(15, 72), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Dual concentric gold turntable rings
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(4.1, 4.17, 72),
      new THREE.MeshBasicMaterial({
        color: '#FAAC18',
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.008;
    scene.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.88, 3.91, 72),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.008;
    scene.add(innerRing);

    // Sync showroom studio lighting with Light / Dark theme toggle
    const applyThemeStudio = () => {
      const isLight = document.documentElement.classList.contains('light');
      if (isLight) {
        scene.background = new THREE.Color('#e8e6e1');
        fog.color.set('#e8e6e1');
        floorMat.color.set('#d8d5ce');
        floorMat.metalness = 0.25;
        floorMat.roughness = 0.35;
      } else {
        scene.background = new THREE.Color('#09090d');
        fog.color.set('#09090d');
        floorMat.color.set('#0e1016');
        floorMat.metalness = 0.78;
        floorMat.roughness = 0.22;
      }
    };
    applyThemeStudio();
    const themeObserver = new MutationObserver(applyThemeStudio);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    // Interactive 360-degree drag orbit
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.theta -= dx * 0.007;
      orbitRef.current.phi = Math.max(0.65, Math.min(1.48, orbitRef.current.phi - dy * 0.005));
    };
    const onPointerUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', onResize);

    const currentLookAt = new THREE.Vector3(0, 0.85, 0);
    let animId = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);

      if (!orbitRef.current.dragging && !prefersReducedMotion) {
        orbitRef.current.theta += 0.0022;
      }

      const radius = targetCameraPos.current.length();
      const isInside = radius < 2.2;

      if (!isInside) {
        const t = orbitRef.current.theta;
        const p = orbitRef.current.phi;
        const desired = new THREE.Vector3(
          radius * Math.sin(p) * Math.sin(t),
          radius * Math.cos(p),
          radius * Math.sin(p) * Math.cos(t)
        );
        camera.position.lerp(desired, 0.07);
      } else {
        camera.position.lerp(targetCameraPos.current, 0.07);
      }

      currentLookAt.lerp(targetLookAt.current, 0.08);
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  // Rebuild sculpted 3D vehicle whenever selection, occupied seats, or camera mode changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (vehicleGroupRef.current) {
      scene.remove(vehicleGroupRef.current);
    }

    const model = createVehicleModel(selectedVehicle, groupSize, cameraMode);
    scene.add(model);
    vehicleGroupRef.current = model;

    if (cameraMode === 'cabin' && selectedVehicle !== 'bike') {
      if (selectedVehicle === 'car') {
        targetCameraPos.current.set(0.0, 1.12, 0.65);
        targetLookAt.current.set(0.0, 0.85, -1.6);
      } else if (selectedVehicle === 'bus_hiace' || selectedVehicle === 'bus_hiace_18') {
        targetCameraPos.current.set(0.18, 1.58, 1.5);
        targetLookAt.current.set(0.0, 1.12, -2.0);
      } else {
        targetCameraPos.current.set(0.22, 1.88, 2.0);
        targetLookAt.current.set(0.0, 1.38, -2.5);
      }
    } else {
      const dist =
        selectedVehicle === 'bus_coaster'
          ? 8.8
          : selectedVehicle === 'bus_hiace' || selectedVehicle === 'bus_hiace_18'
          ? 7.2
          : selectedVehicle === 'bike'
          ? 4.4
          : 5.9;
      targetCameraPos.current.set(dist * 0.65, dist * 0.34, dist * 0.68);
      targetLookAt.current.set(0, selectedVehicle === 'bus_coaster' ? 1.15 : 0.85, 0);
    }
  }, [selectedVehicle, groupSize, cameraMode]);

  return (
    <div className="space-y-8">
      {/* Connected segmented vehicle selector + camera perspective toggle */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Select vehicle"
          className="inline-flex flex-wrap rounded-xl border border-white/10 bg-[#111216] p-1"
        >
          {FLEET.map((vehicle) => {
            const active = selectedVehicle === vehicle.type;
            return (
              <button
                key={vehicle.type}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => handleSelectVehicle(vehicle.type)}
                className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  active
                    ? 'bg-[#FAAC18] text-black'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {vehicle.name}
              </button>
            );
          })}
        </div>

        {selectedVehicle !== 'bike' && (
          <div
            role="group"
            aria-label="Camera perspective"
            className="inline-flex self-start rounded-xl border border-white/10 bg-[#111216] p-1 lg:self-auto"
          >
            <button
              type="button"
              onClick={() => setCameraMode('exterior')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                cameraMode === 'exterior'
                  ? 'bg-white/15 text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Exterior view
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('cabin')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                cameraMode === 'cabin'
                  ? 'bg-white/15 text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Inside the cabin
            </button>
          </div>
        )}
      </div>

      {/* Main 3D Stage + Interactive Controls */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="relative min-w-0 lg:col-span-8">
          <div
            ref={containerRef}
            className="h-[360px] w-full max-w-full cursor-grab overflow-hidden rounded-2xl border border-white/10 bg-[#09090d] active:cursor-grabbing sm:h-[460px]"
            aria-label={`Interactive 3D model of ${currentFleetInfo.name}`}
          />
          <p className="pointer-events-none absolute bottom-4 left-5 text-sm text-white/55">
            Drag to rotate 360 degrees
          </p>
        </div>

        <div className="flex flex-col justify-between space-y-8 lg:col-span-4">
          <div className="space-y-3">
            <h3 className="font-display text-2xl font-semibold tracking-tight text-white">
              {currentFleetInfo.name}
            </h3>
            <p className="text-base leading-relaxed text-white/70">
              {currentFleetInfo.description}
            </p>
          </div>

          {selectedVehicle !== 'bike' ? (
            <div className="space-y-4 border-y border-white/10 py-6">
              <div className="flex items-baseline justify-between">
                <label htmlFor="group-size-slider" className="text-sm font-medium text-white/80">
                  Passengers in your group
                </label>
                <span className="font-display text-2xl font-bold tabular-nums text-[#FAAC18]">
                  {groupSize} / {currentFleetInfo.maxCapacity}
                </span>
              </div>
              <input
                id="group-size-slider"
                type="range"
                min={1}
                max={28}
                value={groupSize}
                onChange={(e) => handleGroupSizeChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#FAAC18]"
              />
              <p className="text-sm text-white/60">
                Slide to match your headcount. Occupied seats glow gold inside the cabin.
              </p>
            </div>
          ) : (
            <div className="space-y-2 border-y border-white/10 py-6">
              <p className="text-sm font-medium text-white/90">
                Courier is in early access
              </p>
              <p className="text-sm leading-relaxed text-white/65">
                Send us your parcel request today. Online pricing and payment are being added next.
              </p>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={handleReserveClick}
              className="w-full rounded-xl bg-[#FAAC18] px-6 py-4 text-base font-semibold text-black transition-colors duration-200 hover:bg-[#ffbe3d]"
            >
              {selectedVehicle === 'bike'
                ? 'Dispatch a parcel'
                : `Reserve ${currentFleetInfo.name}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
