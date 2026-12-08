import * as THREE from 'three';

/**
 * White Wheels brand artwork drawn onto canvases for use as Three.js decals.
 * Textures are created once per page and shared by every model, so rebuilding
 * a vehicle never re-rasterises them. They are flagged `userData.shared` so
 * model disposal leaves them alone.
 */

const GOLD = '#FAAC18';

/** The official shield/chevron polygons (Logos/SVG/Artboard 19.svg), viewBox 200 200 680 680. */
const EMBLEM_POLYS = [
  [840, 406.73, 722.16, 846.45, 623.58, 789.53, 741.43, 349.81],
  [647.97, 486.27, 618.5, 596.18, 540.03, 550.86, 461.5, 596.2, 432.04, 486.27, 540, 423.95],
  [603.78, 651.15, 574.31, 761.08, 540.03, 741.28, 505.69, 761.11, 476.22, 651.15, 540, 614.34],
  [456.42, 789.56, 357.84, 846.47, 240, 406.73, 338.57, 349.81],
  [692.15, 321.37, 662.69, 431.29, 540, 360.46, 417.31, 431.29, 387.85, 321.37, 540, 233.53],
];

/** Draws the emblem centred at (cx, cy) so that it is `size` px tall. */
export function drawEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = GOLD) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 640, size / 640); // the shield spans ~613 units; leave a hair of margin
  ctx.translate(-540, -540);
  ctx.fillStyle = color;
  for (const pts of EMBLEM_POLYS) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function displayFont(): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim();
    if (v) return `${v}, system-ui, sans-serif`;
  } catch {
    /* SSR / no DOM */
  }
  return 'system-ui, sans-serif';
}

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

let badgeTex: THREE.CanvasTexture | null = null;
/** Round dark-chrome badge with a gold ring and the emblem: grilles, tailgates, wheel caps. */
export function getBadgeTexture(): THREE.CanvasTexture {
  if (badgeTex) return badgeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(110, 96, 10, 128, 128, 128);
  g.addColorStop(0, '#2a2d36');
  g.addColorStop(1, '#0b0c10');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.stroke();
  drawEmblem(ctx, 128, 132, 168);
  badgeTex = finish(c);
  return badgeTex;
}

let liveryTex: THREE.CanvasTexture | null = null;
/** Side livery: emblem + "WHITE WHEELS" wordmark on a transparent background. */
export function getLiveryTexture(): THREE.CanvasTexture {
  if (liveryTex) return liveryTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  drawEmblem(ctx, 128, 128, 200);
  ctx.fillStyle = '#0F172A'; // navy ink, matching the photo livery on pearl paint
  ctx.textBaseline = 'middle';
  ctx.font = `700 118px ${displayFont()}`;
  ctx.fillText('WHITE WHEELS', 250, 120, 750);
  ctx.fillStyle = GOLD;
  ctx.fillRect(254, 196, 740, 10);
  liveryTex = finish(c);
  return liveryTex;
}

const plateTex: Partial<Record<'gltf' | 'decal', THREE.CanvasTexture>> = {};
/**
 * Number plate: emblem + "WHITE WHEELS" on white, used in place of a model's own
 * plate. `gltfUv` picks the glTF texture orientation (material maps) or the
 * standard one (decals).
 */
export function getPlateTexture(gltfUv: boolean): THREE.CanvasTexture {
  const key = gltfUv ? 'gltf' : 'decal';
  const cached = plateTex[key];
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#0F172A';
  ctx.strokeRect(7, 7, c.width - 14, c.height - 14);
  drawEmblem(ctx, 140, 128, 170);
  ctx.fillStyle = '#0F172A';
  ctx.textBaseline = 'middle';
  ctx.font = `700 112px ${displayFont()}`;
  ctx.fillText('WHITE WHEELS', 250, 132, 730);
  const tex = finish(c);
  tex.flipY = !gltfUv;
  plateTex[key] = tex;
  return tex;
}
