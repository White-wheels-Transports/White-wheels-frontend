'use client';

import { useEffect, useImperativeHandle, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { VehicleType } from '@/types/booking';
import { THEME_SNAPSHOT_EVENT } from '@/components/ui/ThemeToggle';
import { createVehicleModel, disposeModel } from './vehicleModels';

/**
 * Real-time 3D twin of a fleet photo. The showroom shows the photo at rest and
 * hands off to this view while the user drags, so they can walk all the way
 * around the vehicle; once released it glides back to the photo's camera angle
 * and reports `onHome`, letting the photo fade back in.
 */
export interface VehicleOrbitHandle {
  /** Start a drag at the photo's angle. */
  grab(): void;
  /** Pointer delta since the last call, in CSS px. */
  drag(dx: number, dy: number): void;
  /** End the drag: coast, then glide home. */
  release(): void;
}

interface Pose {
  /** Camera azimuth around the vehicle (radians, 0 = looking at the rear). */
  theta: number;
  /** Camera polar angle from straight up (radians). */
  phi: number;
  radius: number;
  lookY: number;
}

/** Camera poses that line the model up with each studio photo. */
const HOME: Record<VehicleType, Pose> = {
  car: { theta: 2.2, phi: 1.36, radius: 6.4, lookY: 0.62 },
  bus_hiace: { theta: 2.25, phi: 1.34, radius: 8.4, lookY: 1.0 },
  bus_hiace_18: { theta: 2.25, phi: 1.34, radius: 8.6, lookY: 1.05 },
  bus_coaster: { theta: 0.95, phi: 1.34, radius: 11, lookY: 1.35 },
  bike: { theta: 1.95, phi: 1.32, radius: 4.4, lookY: 0.62 },
};

const PHI_MIN = 0.9;
const PHI_MAX = 1.47;
/** Seconds the view rests after release before gliding back to the photo angle. */
const REST_BEFORE_HOME = 1.4;

interface Props {
  vehicle: VehicleType;
  /** True while the 3D view is on screen (renders only then). */
  active: boolean;
  onReady?: () => void;
  onHome?: () => void;
  /** Receives the drag controls (a plain prop: next/dynamic does not forward refs). */
  controlRef: MutableRefObject<VehicleOrbitHandle | null>;
  className?: string;
}

export function VehicleOrbit3D({
  vehicle,
  active,
  onReady,
  onHome,
  controlRef,
  className = '',
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setVehicle(type: VehicleType): void;
    wake(): void;
  } | null>(null);
  const state = useRef({
    pose: { ...HOME[vehicle] },
    home: HOME[vehicle],
    dragging: false,
    velocity: 0,
    idle: 0,
    homing: false,
    active,
  });
  const cb = useRef({ onReady, onHome });
  cb.current = { onReady, onHome };
  state.current.active = active;

  useImperativeHandle(controlRef, () => ({
    grab() {
      const s = state.current;
      if (!s.dragging && !s.homing && s.idle === 0) {
        // Fresh hand-off from the photo: start exactly at its angle
        s.pose = { ...s.home };
      }
      s.dragging = true;
      s.homing = false;
      s.velocity = 0;
      s.idle = 0;
      api.current?.wake();
    },
    drag(dx, dy) {
      const s = state.current;
      const dTheta = -dx * 0.0085;
      s.pose.theta += dTheta;
      s.pose.phi = Math.min(PHI_MAX, Math.max(PHI_MIN, s.pose.phi - dy * 0.004));
      // Smoothed angular velocity (rad per px event), used for coasting
      s.velocity = s.velocity * 0.6 + dTheta * 0.4;
      api.current?.wake();
    },
    release() {
      const s = state.current;
      s.dragging = false;
      s.idle = 0;
      api.current?.wake();
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return; // No WebGL: the showroom keeps the photo-only tilt
    }
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 450;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const dom = renderer.domElement;
    dom.style.cssText = 'width:100%;height:100%;display:block;';
    container.appendChild(dom);

    // Dark studio matching the fleet photography (navy cyclorama, gold turntable ring)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1220');
    scene.fog = new THREE.Fog('#0B1220', 14, 34);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = 0.9;

    scene.add(new THREE.HemisphereLight('#dfe7ff', '#0b1220', 1.1));
    const key = new THREE.DirectionalLight('#fff6e8', 2.6);
    key.position.set(5, 11, 4);
    scene.add(key);
    const rim = new THREE.SpotLight('#9fb4ff', 18, 30, Math.PI / 3, 0.6, 1.2);
    rim.position.set(-6, 7, -6);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 96),
      new THREE.MeshStandardMaterial({ color: '#0d1626', roughness: 0.18, metalness: 0.75 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 4.56, 128),
      new THREE.MeshBasicMaterial({ color: '#F5C46B', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);
    // Overhead light bar, like the softbox in the photos
    const softbox = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 0.25),
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    softbox.position.set(0, 6.2, -6);
    softbox.lookAt(0, 0, 0);
    scene.add(softbox);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 80);
    const look = new THREE.Vector3();

    let model: THREE.Group | null = null;
    let modelType: VehicleType | null = null;
    const setVehicle = (type: VehicleType) => {
      if (type === modelType) return;
      modelType = type;
      if (model) {
        scene.remove(model);
        disposeModel(model);
      }
      model = createVehicleModel(type);
      scene.add(model);
      const s = state.current;
      s.home = HOME[type];
      s.pose = { ...HOME[type] };
      s.dragging = false;
      s.homing = false;
      s.velocity = 0;
      s.idle = 0;
      ring.scale.setScalar(type === 'bus_coaster' ? 1.45 : type === 'bike' ? 0.6 : 1);
      wake();
    };

    const place = (p: Pose) => {
      camera.position.set(
        p.radius * Math.sin(p.phi) * Math.sin(p.theta),
        p.radius * Math.cos(p.phi),
        p.radius * Math.sin(p.phi) * Math.cos(p.theta)
      );
      look.set(0, p.lookY, 0);
      camera.lookAt(look);
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      const s = state.current;
      const p = s.pose;
      let moving = s.dragging;

      if (!s.dragging) {
        if (Math.abs(s.velocity) > 0.0002) {
          // Coast after a flick (frame-rate independent decay)
          p.theta += s.velocity * 60 * dt;
          s.velocity *= Math.exp(-4 * dt);
          moving = true;
        } else {
          s.velocity = 0;
          s.idle += dt;
          if (s.idle > REST_BEFORE_HOME) s.homing = true;
        }
        if (s.homing) {
          // Glide along the shortest way back to the photo's angle
          const turns = Math.round((p.theta - s.home.theta) / (Math.PI * 2));
          const target = s.home.theta + turns * Math.PI * 2;
          const k = 1 - Math.exp(-3.2 * dt);
          p.theta += (target - p.theta) * k;
          p.phi += (s.home.phi - p.phi) * k;
          const done = Math.abs(target - p.theta) < 0.004 && Math.abs(s.home.phi - p.phi) < 0.003;
          if (done) {
            p.theta = s.home.theta;
            p.phi = s.home.phi;
            s.homing = false;
            s.idle = 0;
            cb.current.onHome?.();
          } else {
            moving = true;
          }
        } else if (s.velocity === 0) {
          moving = true; // counting down the rest
        }
      }

      place(p);
      renderer.render(scene, camera);
      if (moving && visible && !document.hidden && s.active) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    function wake() {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    api.current = { setVehicle, wake };

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 180;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      wake();
    });
    ro.observe(container);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
    });
    io.observe(container);
    const onSnapshot = () => renderer.render(scene, camera);
    window.addEventListener(THEME_SNAPSHOT_EVENT, onSnapshot);
    document.addEventListener('visibilitychange', wake);

    setVehicle(vehicle);
    // Draw the first frame now so the hand-off never shows an empty canvas
    place(state.current.pose);
    renderer.render(scene, camera);
    cb.current.onReady?.();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_SNAPSHOT_EVENT, onSnapshot);
      document.removeEventListener('visibilitychange', wake);
      api.current = null;
      if (model) disposeModel(model);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
    // The stage is built once; vehicle changes go through setVehicle below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.setVehicle(vehicle);
  }, [vehicle]);

  useEffect(() => {
    if (active) api.current?.wake();
  }, [active]);

  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
