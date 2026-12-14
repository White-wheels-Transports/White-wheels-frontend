'use client';

import { useEffect, useRef, useState } from 'react';
import type { Color } from 'three';
import { VehicleScene, type SceneKind } from './VehicleScene';
import type { RoadSceneHandle, ScenePalette } from '@/components/three/roadScene';
import { THEME_SNAPSHOT_EVENT } from '@/components/ui/ThemeToggle';

/**
 * Fleet card scene: a White Wheels vehicle cruising down a night (dark mode) or
 * misty-morning (light mode) road, rendered with three.js.
 *
 * three.js loads only once the card nears the viewport, renders only while the
 * card is on screen and the tab is visible, and honours reduced motion with a
 * still frame. All cards share one WebGL renderer and one animation loop, and
 * are built one at a time (see roadScene.ts). Until the first frame (or if WebGL is unavailable) the SVG
 * scene shows instead. Hovering the card speeds the vehicle up.
 */
export function RoadScene({ kind, className = '' }: { kind: SceneKind; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || !hasWebGL()) return;

    let handle: RoadSceneHandle | null = null;
    let loading = false;
    let disposed = false;
    let onScreen = false;
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const run = () => {
      if (!handle) return;
      if (onScreen && !document.hidden) handle.start();
      else handle.stop();
    };

    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const [{ createRoadScene }, THREE] = await Promise.all([import('@/components/three/roadScene'), import('three')]);
        if (disposed) return;
        const palette = () => readPalette(wrap, (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace));
        let shown = false;
        const created = await createRoadScene(canvas, kind, palette(), {
          motion,
          onFrame: () => {
            if (!shown) {
              shown = true;
              setReady(true);
            }
          },
        });
        if (disposed) {
          created.dispose();
          return;
        }
        handle = created;
        // Builds wait their turn: the theme may have changed since this one was queued.
        handle.setPalette(palette());
        themeObserver.disconnect();
        themeObserver = new MutationObserver(() => handle?.setPalette(palette()));
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
        run();
      } catch {
        // WebGL failed: the SVG scene stays.
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) void load();
        run();
      },
      { rootMargin: '200px 0px' },
    );
    io.observe(wrap);

    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) handle?.resize(width, height);
    });
    ro.observe(wrap);

    let themeObserver = new MutationObserver(() => undefined);
    const card = wrap.closest('.group') ?? wrap;
    const enter = () => handle?.setBoost(true);
    const leave = () => handle?.setBoost(false);
    card.addEventListener('mouseenter', enter);
    card.addEventListener('mouseleave', leave);
    document.addEventListener('visibilitychange', run);
    // The theme switch copies the screen; a WebGL canvas is blank once composited, so draw a fresh frame first.
    const snapshot = () => handle?.renderNow();
    window.addEventListener(THEME_SNAPSHOT_EVENT, snapshot);

    return () => {
      disposed = true;
      io.disconnect();
      ro.disconnect();
      themeObserver.disconnect();
      card.removeEventListener('mouseenter', enter);
      card.removeEventListener('mouseleave', leave);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener(THEME_SNAPSHOT_EVENT, snapshot);
      handle?.dispose();
      handle = null;
      setReady(false);
    };
  }, [kind]);

  return (
    <div ref={wrapRef} className={`relative h-full w-full ${className}`}>
      <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-0' : 'opacity-100'}`}>
        <VehicleScene kind={kind} />
      </div>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}

let webgl: boolean | undefined;
function hasWebGL() {
  if (webgl === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      webgl = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); // hand the probe context back
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/** Reads the `--scene-*` variables (as resolved for this card's theme scope). */
function readPalette(el: Element, color: (r: number, g: number, b: number) => Color): ScenePalette {
  const css = getComputedStyle(el);
  const rgb = (name: string) => {
    const [r = 0, g = 0, b = 0] = css.getPropertyValue(`--scene-${name}`).trim().split(/[\s,]+/).map(Number);
    return color(r, g, b);
  };
  const num = (name: string, fallback: number) => {
    const n = parseFloat(css.getPropertyValue(`--scene-${name}`));
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    night: num('night-a', 1) > 0.5,
    skyTop: rgb('sky-top'),
    skyBottom: rgb('sky-bottom'),
    cityFar: rgb('city-far'),
    city: rgb('city'),
    ground: rgb('ground'),
    road: rgb('road'),
    roadNear: rgb('road-near'),
    line: rgb('line'),
    fog: rgb('fog'),
    fogA: num('fog-a', 0.2),
  };
}
