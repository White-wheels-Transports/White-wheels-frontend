'use client';

import { useEffect, useImperativeHandle, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { VehicleType } from '@/types/booking';
import { THEME_SNAPSHOT_EVENT } from '@/components/ui/ThemeToggle';
import { getFleetModel, prefetchFleetModels } from './fleetModels';

/**
 * The showroom's 3D stage: the branded fleet model on a studio turntable. Drag
 * to walk all the way around it; on release it coasts, rests, then glides back
 * to its presentation angle (reported through `onHome`).
 */
export interface VehicleOrbitHandle {
  /** Start a drag from the current view. */
  grab(): void;
  /** Pointer delta since the last call, in CSS px. */
  drag(dx: number, dy: number): void;
  /** End the drag: coast, then glide home. */
  release(): void;
}

interface Pose {
  /** Camera azimuth around the vehicle (radians, 0 = looking at the tail; nose is -z). */
  theta: number;
  /** Camera polar angle from straight up (radians). */
  phi: number;
  radius: number;
  lookY: number;
}

/**
 * Camera poses that line each model up with its studio photo. Radius is in
 * vehicle lengths, lookY in vehicle heights, so they hold for any model scale.
 */
const HOME: Record<VehicleType, Pose> = {
  car: { theta: 3.75, phi: 1.42, radius: 1.18, lookY: 0.4 },
  bus_hiace: { theta: 3.72, phi: 1.4, radius: 1.3, lookY: 0.45 },
  bus_hiace_18: { theta: 3.72, phi: 1.4, radius: 1.28, lookY: 0.45 },
  bus_coaster: { theta: 2.2, phi: 1.4, radius: 1.28, lookY: 0.45 },
  bike: { theta: 2.05, phi: 1.4, radius: 1.75, lookY: 0.48 },
};

/** HOME pose for a loaded model, in metres. */
function homeFor(type: VehicleType, dims: THREE.Vector3): Pose {
  const h = HOME[type];
  return { ...h, radius: h.radius * dims.z, lookY: h.lookY * dims.y };
}

const PHI_MIN = 0.9;
const PHI_MAX = 1.47;
/** Seconds the view rests after release before gliding back to the photo angle. */
const REST_BEFORE_HOME = 1.4;

interface Props {
  vehicle: VehicleType;
  /** True while the 3D view is on screen (renders only then). */
  active: boolean;
  /** Called once the given vehicle is loaded and drawn (safe to hand off to). */
  onReady?: (vehicle: VehicleType) => void;
  onHome?: () => void;
  /** WebGL is missing or the model could not be loaded. */
  onUnavailable?: () => void;
  /** Receives the drag controls (a plain prop: next/dynamic does not forward refs). */
  controlRef: MutableRefObject<VehicleOrbitHandle | null>;
  className?: string;
}

export function VehicleOrbit3D({
  vehicle,
  active,
  onReady,
  onHome,
  onUnavailable,
  controlRef,
  className = '',
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setVehicle(type: VehicleType): void;
    wake(): void;
  } | null>(null);
  const state = useRef({
    pose: { ...HOME[vehicle] } as Pose,
    home: HOME[vehicle] as Pose,
    dragging: false,
    velocity: 0,
    idle: 0,
    homing: false,
    active,
  });
  const cb = useRef({ onReady, onHome, onUnavailable });
  cb.current = { onReady, onHome, onUnavailable };
  state.current.active = active;

  useImperativeHandle(controlRef, () => ({
    grab() {
      const s = state.current;
      // Pick up from wherever the view is (mid-coast or mid-glide included)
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
      cb.current.onUnavailable?.(); // No WebGL: the showroom shows the branded photo
      return;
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

    scene.add(new THREE.HemisphereLight('#dfe7ff', '#0b1220', 0.8));
    const key = new THREE.DirectionalLight('#fff6e8', 2.6);
    key.position.set(5, 11, 4);
    scene.add(key);
    const rim = new THREE.SpotLight('#9fb4ff', 18, 30, Math.PI / 3, 0.6, 1.2);
    rim.position.set(-6, 7, -6);
    scene.add(rim);

    // Unlit studio floor: deep navy with a soft pool of light under the vehicle,
    // like the fleet photography (a lit floor reads grey next to the photos)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = floorCanvas.height = 256;
    const fctx = floorCanvas.getContext('2d')!;
    const pool = fctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    pool.addColorStop(0, '#1b2840');
    pool.addColorStop(0.35, '#111b2e');
    pool.addColorStop(1, '#0B1220');
    fctx.fillStyle = pool;
    fctx.fillRect(0, 0, 256, 256);
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 96),
      new THREE.MeshBasicMaterial({ map: floorTex, fog: true })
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

    // Models are cached and shared (see fleetModels), so they are swapped, never disposed here.
    let model: THREE.Group | null = null;
    let wanted: VehicleType | null = null;
    let disposed = false;
    let prefetched = false;
    const setVehicle = (type: VehicleType) => {
      if (type === wanted) return;
      wanted = type;
      getFleetModel(type)
        .then((next) => {
          if (disposed || wanted !== type) return;
          if (model) scene.remove(model);
          model = next;
          scene.add(model);
          const dims = model.userData.dims as THREE.Vector3;
          const s = state.current;
          s.home = homeFor(type, dims);
          s.pose = { ...s.home };
          s.dragging = false;
          s.homing = false;
          s.velocity = 0;
          s.idle = 0;
          ring.scale.setScalar(Math.max(0.45, (dims.z * 0.62) / 4.5));
          place(s.pose);
          renderer.render(scene, camera);
          cb.current.onReady?.(type);
          if (!prefetched) {
            prefetched = true;
            prefetchFleetModels(type);
          }
        })
        .catch(() => {
          if (!disposed && wanted === type) cb.current.onUnavailable?.();
        });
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

    // onReady fires only after the model is in and drawn, so a hand-off never shows an empty stage
    setVehicle(vehicle);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_SNAPSHOT_EVENT, onSnapshot);
      document.removeEventListener('visibilitychange', wake);
      api.current = null;
      disposed = true;
      if (model) scene.remove(model);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      envTex.dispose();
      floorTex.dispose();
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
