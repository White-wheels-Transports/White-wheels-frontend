import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVehicle, type VehicleKind } from './vehicles';
import { facadeTexture, moonTexture, radialTexture, skyTexture, sunTexture } from './livery';

/**
 * The fleet card scene in WebGL: a White Wheels vehicle cruising down a wet
 * city road — a foggy night with a moon, lit windows and street lamps in dark
 * mode, a misty morning with a pale sun in light mode. The vehicle stays put
 * while the road, lamps and buildings stream past (real perspective gives the
 * parallax); the wheels roll at road speed and the wet tarmac mirrors the body.
 */

/** Scene palette, read from the `--scene-*` CSS variables by the React wrapper. */
export interface ScenePalette {
  night: boolean;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  cityFar: THREE.Color;
  city: THREE.Color;
  ground: THREE.Color;
  road: THREE.Color;
  roadNear: THREE.Color;
  line: THREE.Color;
  fog: THREE.Color;
  fogA: number;
}

export interface RoadSceneHandle {
  setPalette(p: ScenePalette): void;
  /** Hovering the card: speed up and flare the headlights. */
  setBoost(on: boolean): void;
  resize(width: number, height: number): void;
  /** Draws a frame right now, so the canvas can be copied in the same task (theme-switch snapshot). */
  renderNow(): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

const LAMP = 0xfff7e3;
const GOLD = 0xffaa00;
const CRUISE = 6; // m/s
const BOOST = 15;

interface Scroller {
  obj: THREE.Object3D;
  base: number;
  period: number;
}

/* ─── One renderer, one loop, one build at a time ─────────────────────
 * Every card used to own a WebGL context. Contexts can't share compiled
 * shaders, so each card compiled the same programs and built the same
 * environment map, all in one go as the fleet section scrolled in (seconds of
 * frozen page on a laptop GPU). Now one offscreen renderer draws every scene
 * and each card copies its picture into a plain 2D canvas.
 */

let shared: { renderer: THREE.WebGLRenderer; env: THREE.Texture; pixelRatio: number } | null = null;

function sharedRenderer() {
  if (!shared) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    shared = { renderer, env, pixelRatio };
  }
  return shared;
}

/** Draws `scene` into the bottom-left `w`×`h` of the shared canvas (grown, never shrunk, so sizes don't thrash). */
function renderShared(scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, exposure: number) {
  const { renderer } = sharedRenderer();
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x < w || size.y < h) renderer.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
  renderer.toneMappingExposure = exposure;
  renderer.setViewport(0, 0, w, h);
  renderer.render(scene, camera);
  return renderer.domElement;
}

type Tick = (dt: number) => void;
/** Each scene's time since it last drew. */
const ticking = new Map<Tick, number>();
let loopRaf = 0;
let loopLast = 0;
let loopFrame = 0;
/**
 * Each scene draws on every other display frame, and neighbouring cards take
 * turns, so the GPU does half the work per frame while the page itself (scroll,
 * hover) keeps the display's full rate. 30 fps is plenty for a cruising scene.
 */
function loop(now: number) {
  const dt = loopLast ? Math.min(0.05, (now - loopLast) / 1000) : 0;
  loopLast = now;
  loopFrame++;
  let i = 0;
  for (const [tick, waited] of ticking) {
    const due = waited + dt;
    if ((loopFrame + i++) % 2 === 0) {
      ticking.set(tick, 0);
      tick(Math.min(0.1, due));
    } else {
      ticking.set(tick, due);
    }
  }
  loopRaf = ticking.size ? requestAnimationFrame(loop) : 0;
}
function startTick(tick: Tick) {
  if (ticking.has(tick)) return;
  ticking.set(tick, 0);
  if (!loopRaf) {
    loopLast = 0;
    loopRaf = requestAnimationFrame(loop);
  }
}

/** Builds run one after another, each in an idle moment, so scrolling stays smooth. */
let buildQueue: Promise<unknown> = Promise.resolve();
const idle = () =>
  new Promise<void>((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 600 });
    else setTimeout(resolve, 30);
  });

export function createRoadScene(
  canvas: HTMLCanvasElement,
  kind: VehicleKind,
  palette: ScenePalette,
  opts: { motion: boolean; onFrame?: () => void },
): Promise<RoadSceneHandle> {
  const built = buildQueue.then(async () => {
    await idle();
    const handle = buildRoadScene(canvas, kind, palette, opts);
    await handle.ready;
    return handle;
  });
  buildQueue = built.catch(() => undefined);
  return built;
}

function buildRoadScene(
  canvas: HTMLCanvasElement,
  kind: VehicleKind,
  palette: ScenePalette,
  opts: { motion: boolean; onFrame?: () => void },
): RoadSceneHandle & { ready: Promise<void> } {
  const { renderer, env, pixelRatio } = sharedRenderer();
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas unavailable');
  let exposure = 1;

  const scene = new THREE.Scene();
  scene.environment = env;

  const camera = new THREE.PerspectiveCamera(22, 2, 0.5, 400);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  /* ─── Lights ─── */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.position.set(-6, 10, 8);
  const rimLight = new THREE.DirectionalLight(0xbfd2ff, 0.6);
  rimLight.position.set(8, 6, -10);
  scene.add(hemi, key, rimLight);

  /* ─── Sky ─── */
  const sky = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(600, 200)),
    keep(new THREE.MeshBasicMaterial({ fog: false, depthWrite: false })),
  );
  sky.position.set(0, 60, -150);
  scene.add(sky);

  const stars = (() => {
    const pts: number[] = [];
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) pts.push((rand() - 0.5) * 300, 8 + rand() * 50, -140);
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false }));
    return new THREE.Points(geo, mat);
  })();
  scene.add(stars);

  const moonMat = keep(new THREE.SpriteMaterial({ map: keep(moonTexture()), fog: false, depthWrite: false, transparent: true }));
  const sunMat = keep(new THREE.SpriteMaterial({ map: keep(sunTexture()), fog: false, depthWrite: false, transparent: true }));
  const moon = new THREE.Sprite(moonMat);
  const sun = new THREE.Sprite(sunMat);
  scene.add(moon, sun);

  /* ─── Road ─── */
  const scrollers: Scroller[] = [];
  const scroll = (obj: THREE.Object3D, period: number) => {
    scrollers.push({ obj, base: obj.position.x, period });
    scene.add(obj);
  };

  const roadGeo = keep(new THREE.PlaneGeometry(400, 16, 1, 16));
  roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(roadGeo.attributes.position.count * 3), 3));
  const roadMat = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, transparent: true, opacity: 0.84 }),
  );
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.z = 4;
  road.renderOrder = 1;
  scene.add(road);

  const groundMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.85 }));
  const kerb = new THREE.Mesh(keep(new THREE.BoxGeometry(400, 0.16, 0.35)), groundMat);
  kerb.position.set(0, 0.08, -4.2);
  const pavement = new THREE.Mesh(keep(new THREE.BoxGeometry(400, 0.14, 6)), groundMat);
  pavement.position.set(0, 0.07, -7.4);
  scene.add(kerb, pavement);

  const lineMat = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55 }));
  const edgeLine = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 0.12)), lineMat);
  edgeLine.rotation.x = -Math.PI / 2;
  edgeLine.position.set(0, 0.01, -3.7);
  edgeLine.renderOrder = 2;
  scene.add(edgeLine);

  const dashGeo = keep(new THREE.PlaneGeometry(3, 0.16));
  const dashMat = keep(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.7 }));
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(i * 6, 0.012, 2.5);
    d.renderOrder = 2;
    scroll(d, 84);
  }

  /* ─── Street lamps (lit at night) ─── */
  const poleMat = keep(new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5, metalness: 0.6 }));
  const bulbMat = keep(new THREE.MeshBasicMaterial({ color: LAMP }));
  const glowTex = keep(radialTexture('rgba(255,247,227,0.9)', 'rgba(255,247,227,0)'));
  const glowMat = keep(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const coneMat = keep(
    new THREE.MeshBasicMaterial({ color: LAMP, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  const poolMat = keep(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.35, blending: THREE.AdditiveBlending }));
  const lampLights: THREE.PointLight[] = [];
  const lampGlows: THREE.Object3D[] = [];
  const poleGeo = keep(new THREE.CylinderGeometry(0.07, 0.1, 7, 12));
  const armGeo = keep(new THREE.BoxGeometry(0.08, 0.08, 2.2));
  const headGeo = keep(new THREE.BoxGeometry(0.7, 0.12, 0.3));
  const bulbGeo = keep(new THREE.BoxGeometry(0.5, 0.03, 0.2));
  const coneGeo = keep(new THREE.ConeGeometry(2.4, 6.8, 24, 1, true));
  const poolGeo = keep(new THREE.PlaneGeometry(7, 5));
  for (let i = 0; i < 3; i++) {
    const post = new THREE.Group();
    post.position.set(i * 18 - 4, 0, -5);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 3.5;
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0, 6.95, 1.05);
    const head = new THREE.Mesh(headGeo, poleMat);
    head.position.set(0, 6.95, 2.1);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 6.87, 2.1);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(2.6, 2.6, 1);
    glow.position.set(0, 6.8, 2.1);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, 3.45, 2.3);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.02, 2.6);
    pool.renderOrder = 3;
    const light = new THREE.PointLight(LAMP, 0, 22, 1.6);
    light.position.set(0, 6.6, 2.4);
    post.add(pole, arm, head, bulb, glow, cone, pool, light);
    lampLights.push(light);
    lampGlows.push(glow, cone, pool, bulb);
    scroll(post, 54);
  }

  /* ─── Buildings: near row with windows, far skyline in the fog ─── */
  const facades = [0, 1, 2, 3].map((i) => keep(facadeTexture(11 + i * 97, 0.32)));
  facades.forEach((t) => (t.wrapS = t.wrapT = THREE.RepeatWrapping));
  const nearMats = facades.map((t) => keep(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.15, emissiveMap: t, emissive: 0xffc46e })));
  const farMat = keep(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.1 }));
  let bx = -40;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (bx < 50) {
    const w = 6 + rnd() * 8;
    const h = 3 + rnd() * 7;
    const d = 6;
    const geo = keep(new THREE.BoxGeometry(w, h, d));
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (w / 3.2), uv.getY(k) * (h / 6));
    const b = new THREE.Mesh(geo, nearMats[Math.floor(rnd() * nearMats.length)]);
    b.position.set(bx + w / 2, h / 2, -26 - rnd() * 6);
    scroll(b, 90);
    bx += w + 0.6 + rnd() * 2.5;
  }
  bx = -90;
  while (bx < 110) {
    const w = 8 + rnd() * 12;
    const h = 6 + rnd() * 12;
    const b = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, 8)), farMat);
    b.position.set(bx + w / 2, h / 2, -70 - rnd() * 14);
    scroll(b, 200);
    bx += w + 2 + rnd() * 6;
  }

  /* ─── Drifting low fog ─── */
  const fogTex = keep(radialTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'));
  const fogMat = keep(new THREE.SpriteMaterial({ map: fogTex, transparent: true, depthWrite: false, fog: false }));
  const fogBanks: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Sprite(fogMat);
    f.scale.set(40, 3.2, 1);
    f.position.set(i * 24 - 60, 1.4 + (i % 2) * 0.6, -20 - (i % 3) * 6);
    fogBanks.push(f);
    scroll(f, 144);
  }

  /* ─── The vehicle, its wet-road reflection, contact shadow and headlights ─── */
  const vehicle = buildVehicle(kind);
  const car = new THREE.Group();
  car.add(vehicle.group);
  car.position.x = -vehicle.length * 0.06;
  scene.add(car);

  const mirror = vehicle.group.clone();
  mirror.scale.y = -1;
  const mirrorHolder = new THREE.Group();
  mirrorHolder.add(mirror);
  mirrorHolder.position.x = car.position.x;
  scene.add(mirrorHolder);

  const spinners: { obj: THREE.Object3D; sign: number }[] = [];
  for (const root of [vehicle.group, mirror]) {
    root.traverse((o) => {
      if (o.userData.spin) spinners.push({ obj: o, sign: o.userData.spin as number });
    });
  }

  const shadowTex = keep(radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'));
  const shadow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(vehicle.length * 1.25, vehicle.width * 1.9)),
    keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(car.position.x, 0.015, 0);
  shadow.renderOrder = 3;
  scene.add(shadow);

  const beamMat = keep(
    new THREE.MeshBasicMaterial({ color: LAMP, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  const beamGeo = keep(new THREE.ConeGeometry(1.4, 9, 24, 1, true));
  beamGeo.translate(0, -4.5, 0);
  const headPoolMat = keep(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.5, blending: THREE.AdditiveBlending }));
  const headPool = new THREE.Mesh(keep(new THREE.PlaneGeometry(10, 3.4)), headPoolMat);
  headPool.rotation.x = -Math.PI / 2;
  const front = car.position.x + vehicle.lamp.x;
  headPool.position.set(front + 4.6, 0.025, 0);
  headPool.renderOrder = 3;
  scene.add(headPool);
  const beams: THREE.Mesh[] = [];
  for (const s of [1, -1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(front, vehicle.lamp.y, s * vehicle.lamp.z);
    beam.rotation.z = Math.PI / 2 - 0.08; // point forward, dipped
    beams.push(beam);
    scene.add(beam);
  }
  const headSpot = new THREE.SpotLight(LAMP, 0, 26, 0.55, 0.7, 1.4);
  headSpot.position.set(front, vehicle.lamp.y, 0);
  headSpot.target.position.set(front + 8, 0, 0);
  scene.add(headSpot, headSpot.target);

  /* ─── Palette (night / day) ─── */
  let boost = false;
  let night = palette.night;
  function setPalette(p: ScenePalette) {
    night = p.night;
    const skyTex = skyTexture(`#${p.skyTop.getHexString()}`, `#${p.skyBottom.getHexString()}`);
    const skyMat = sky.material as THREE.MeshBasicMaterial;
    skyMat.map?.dispose();
    skyMat.map = skyTex;
    skyMat.needsUpdate = true;
    scene.background = p.skyBottom;
    scene.fog = new THREE.Fog(p.night ? p.skyBottom.clone() : p.fog.clone().lerp(p.skyBottom, 0.5), p.night ? 20 : 22, p.night ? 110 : 120);

    const colors = roadGeo.attributes.color as THREE.BufferAttribute;
    const pos = roadGeo.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = THREE.MathUtils.clamp((-pos.getY(i) + 8) / 16, 0, 1); // 0 far kerb → 1 near the camera
      c.copy(p.road).lerp(p.roadNear, t);
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    roadMat.roughness = p.night ? 0.28 : 0.45;
    roadMat.envMapIntensity = p.night ? 0.12 : 0.15;
    roadMat.opacity = p.night ? 0.88 : 0.92;

    groundMat.color.copy(p.ground);
    lineMat.color.copy(p.line);
    nearMats.forEach((m) => {
      m.color.copy(p.city).multiplyScalar(p.night ? 1 : 0.85);
      m.emissiveIntensity = p.night ? 1.3 : 0;
    });
    farMat.color.copy(p.cityFar);
    fogMat.color.copy(p.fog);
    fogMat.opacity = Math.min(1, p.fogA * (p.night ? 2.2 : 0.9));

    hemi.color.set(p.night ? 0x9aa8c8 : 0xffffff);
    hemi.groundColor.copy(p.ground);
    hemi.intensity = p.night ? 0.35 : 0.75;
    key.color.set(p.night ? 0xb8c6e6 : 0xfff2dc);
    key.intensity = p.night ? 0.5 : 1.7;
    key.position.set(p.night ? 10 : -8, 12, p.night ? -4 : 8);
    rimLight.intensity = p.night ? 1.2 : 0.4;
    scene.environmentIntensity = p.night ? 0.32 : 0.6;
    exposure = p.night ? 1.05 : 0.82;

    stars.visible = p.night;
    moon.visible = p.night;
    sun.visible = !p.night;
    lampLights.forEach((l) => (l.intensity = p.night ? 30 : 0));
    lampGlows.forEach((o) => (o.visible = p.night));
    applyLights();
    frame(0);
  }

  function applyLights() {
    const flare = boost ? 1.35 : 1;
    headSpot.intensity = (night ? 90 : 12) * flare;
    beamMat.opacity = (night ? 0.07 : 0.025) * flare;
    headPoolMat.opacity = (night ? 0.45 : 0.12) * flare;
  }

  /* ─── Framing ─── */
  let width = 1;
  let height = 1;
  function frameCamera() {
    const aspect = width / height;
    camera.aspect = aspect;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const tanV = Math.tan(vfov / 2);
    const projected = vehicle.length + vehicle.width * 0.06;
    const dW = projected / 0.74 / (2 * tanV * aspect);
    const dH = vehicle.height / 0.46 / (2 * tanV);
    const dist = Math.max(dW, dH);
    const target = new THREE.Vector3(car.position.x + vehicle.length * 0.05, vehicle.height * 0.62, 0);
    const dir = new THREE.Vector3(0.04, 0.05, 1).normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // the moon / sun sits top-right of the frame, far behind everything
    const celestial = new THREE.Vector3(0.7, 0.8, 0.5).unproject(camera);
    const ray = celestial.sub(camera.position).normalize();
    const at = camera.position.clone().addScaledVector(ray, 60);
    const size = 60 * 2 * tanV * 0.36;
    moon.position.copy(at);
    moon.scale.set(size, size, 1);
    sun.position.copy(at);
    sun.scale.set(size * 1.1, size * 1.1, 1);
  }

  /* ─── Loop ─── */
  let compiled = false;
  let disposed = false;
  let speed = opts.motion ? CRUISE : 0;
  let dist = 0;
  let clock = 0;
  const wrap = (v: number, period: number) => ((((v + period / 2) % period) + period) % period) - period / 2;

  function frame(dt: number) {
    if (opts.motion) {
      const target = boost ? BOOST : CRUISE;
      speed += (target - speed) * Math.min(1, dt * 2.2);
    }
    dist += speed * dt;
    clock += dt;
    const cx = camera.position.x;
    for (const s of scrollers) s.obj.position.x = cx + wrap(s.base - dist - cx, s.period);
    for (const s of spinners) s.obj.rotation.z = (s.sign * dist) / vehicle.wheelRadius;
    if (opts.motion) {
      const bob = Math.sin(clock * 13) * 0.006 * (speed / BOOST) + Math.sin(clock * 3.1) * 0.004;
      vehicle.group.position.y = bob;
      mirror.position.y = bob;
    }
    if (!compiled || disposed) return;
    const src = renderShared(scene, camera, width, height, exposure);
    const pw = canvas.width;
    const ph = canvas.height;
    // The viewport sits at the bottom-left of the shared canvas (GL's origin).
    ctx!.drawImage(src, 0, src.height - ph, pw, ph, 0, 0, pw, ph);
    opts.onFrame?.();
  }

  const tick: Tick = (dt) => frame(dt);

  function sizeCanvas() {
    canvas.width = Math.max(1, Math.round(width * pixelRatio));
    canvas.height = Math.max(1, Math.round(height * pixelRatio));
  }

  const handle: RoadSceneHandle = {
    setPalette,
    setBoost(on) {
      boost = on;
      applyLights();
      if (!opts.motion) frame(0);
    },
    renderNow() {
      frame(0);
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      sizeCanvas();
      frameCamera();
      frame(0);
    },
    start() {
      if (opts.motion) startTick(tick);
    },
    stop() {
      ticking.delete(tick);
    },
    dispose() {
      disposed = true;
      handle.stop();
      vehicle.dispose();
      const skyMap = (sky.material as THREE.MeshBasicMaterial).map;
      skyMap?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };

  const rect = canvas.getBoundingClientRect();
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  sizeCanvas();
  frameCamera();
  setPalette(palette);
  // Shaders compile in the background where the browser supports it
  // (KHR_parallel_shader_compile); the second card onwards reuses them.
  const ready = renderer.compileAsync(scene, camera).then(() => {
    compiled = true;
    frame(0);
  });
  return Object.assign(handle, { ready });
}
