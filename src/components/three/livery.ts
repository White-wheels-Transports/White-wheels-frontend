import * as THREE from 'three';

/**
 * White Wheels livery drawn onto canvases (emblem, wordmark) for the road
 * scene's vehicles. `drawEmblem` is the single place the brand mark is drawn:
 * swap its artwork here and every vehicle picks it up.
 */

export const GOLD = '#FFAA00';

/** The brand mark (same artwork as components/ui/BrandLogo), centred at (cx, cy), `size` px square. */
export function drawEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, bars = '#1A1C20') {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  const bar = (x: number, angle: number) => {
    ctx.save();
    ctx.translate(x, 25);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.beginPath();
    ctx.roundRect(0, 0, 18, 58, 3);
    ctx.fillStyle = bars;
    ctx.fill();
    ctx.restore();
  };
  bar(8, -8);
  bar(74, 8);
  ctx.fillStyle = GOLD;
  for (const d of [
    [34, 56, 50, 46, 66, 56, 62, 64, 50, 56, 38, 64],
    [28, 38, 50, 28, 72, 38, 66, 46, 50, 38, 34, 46],
    [28, 20, 50, 10, 72, 20, 66, 28, 50, 20, 34, 28],
  ]) {
    ctx.beginPath();
    ctx.moveTo(d[0], d[1]);
    for (let i = 2; i < d.length; i += 2) ctx.lineTo(d[i], d[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Emblem alone (square, transparent). */
export function emblemTexture() {
  const [c, ctx] = canvas(256, 256);
  drawEmblem(ctx, 128, 128, 240);
  return texture(c);
}

/** Emblem + "WHITE WHEELS" wordmark (+ optional sub-line) for the side of a bus or box. */
export function wordmarkTexture(sub?: string) {
  const [c, ctx] = canvas(1024, 256);
  drawEmblem(ctx, 118, 128, 200);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1A1C20';
  ctx.font = '900 92px system-ui, "Segoe UI", Arial, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('WHITE WHEELS', 236, sub ? 104 : 132);
  if (sub) {
    ctx.fillStyle = GOLD;
    ctx.font = '700 46px system-ui, "Segoe UI", Arial, sans-serif';
    ctx.letterSpacing = '14px';
    ctx.fillText(sub, 240, 186);
  }
  return texture(c);
}

/** Soft radial blob (contact shadows, light pools, glows). */
export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texture(c);
}

/** Building facade: a grid of windows, a share of them lit (alpha marks the lit ones for the emissive map). */
export function facadeTexture(seed: number, litShare: number) {
  const [c, ctx] = canvas(128, 256);
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 246; y += 26) {
    for (let x = 12; x < 118; x += 26) {
      if (rand() < litShare) {
        const warm = 160 + Math.floor(rand() * 95);
        ctx.fillStyle = `rgb(255 ${warm} ${Math.floor(warm * 0.55)})`;
        ctx.fillRect(x, y, 9, 12);
      }
    }
  }
  return texture(c);
}

/** Vertical sky gradient. */
export function skyTexture(top: string, bottom: string) {
  const [c, ctx] = canvas(4, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  return texture(c);
}

/** Crescent moon with a halo. */
export function moonTexture() {
  const [c, ctx] = canvas(256, 256);
  // crescent first, then the halo slipped in behind it
  ctx.fillStyle = '#F4F1E8';
  ctx.beginPath();
  ctx.arc(128, 128, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(150, 112, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-over';
  const halo = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  halo.addColorStop(0, 'rgba(244,241,232,0.22)');
  halo.addColorStop(1, 'rgba(244,241,232,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);
  return texture(c);
}

/** Pale morning sun. */
export function sunTexture() {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,224,150,1)');
  g.addColorStop(0.3, 'rgba(255,211,122,0.95)');
  g.addColorStop(0.36, 'rgba(255,170,0,0.25)');
  g.addColorStop(1, 'rgba(255,170,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return texture(c);
}
