'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'ww-theme';
/**
 * Fired on window right before the theme switch copies the screen. WebGL scenes
 * listen and draw a frame synchronously, so their canvas can be copied (a WebGL
 * canvas only holds its picture within the task that drew it).
 */
export const THEME_SNAPSHOT_EVENT = 'ww:theme-snapshot';

/**
 * Runs in <head> before first paint (see layout.tsx) so the page never flashes
 * the wrong theme. Saved choice wins; otherwise follow the device setting.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}var r=document.documentElement;r.classList.remove('light','dark');r.classList.add(t);}catch(e){document.documentElement.classList.add('dark');}})();`;

const currentTheme = (): Theme =>
  document.documentElement.classList.contains('light') ? 'light' : 'dark';

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private mode: theme still applies for this visit */
  }
}

const PUSH_MS = 600; // to light: the light bursts out of the button
const SUCK_MS = 650; // to dark: the light is sucked back into it
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t ** 3;

/** Attributes that can point at an id (`url(#x)` or `#x`) inside SVG. */
const ID_REF_ATTRS = ['fill', 'stroke', 'filter', 'mask', 'clip-path', 'href', 'xlink:href', 'style', 'marker-start', 'marker-mid', 'marker-end'];

/**
 * A still copy of what is on screen, in the given (old) theme. The layer is
 * its own scroll box scrolled to the page's position, so sticky headers stick
 * exactly as on the page; inner scroll positions, typed form values and canvas
 * drawings are carried over. SVG ids are renamed so the copy's gradients, masks
 * and filters resolve to the copy (old theme), not to the live page (new theme).
 * Returns the layer plus a function to run once it is in the document.
 */
function snapshotLayer(theme: Theme): { layer: HTMLDivElement; afterMount: () => void } {
  const layer = document.createElement('div');
  layer.className = `theme-wipe theme-scope-${theme}${theme === 'dark' ? ' dark' : ''}`;
  layer.setAttribute('aria-hidden', 'true');

  const page = document.createElement('div');
  page.className = document.body.className;
  page.style.cssText = `position:relative;width:${document.documentElement.clientWidth}px;min-height:100%;`;

  window.dispatchEvent(new Event(THEME_SNAPSHOT_EVENT));

  const scrolled: [Element, number, number][] = [];
  for (const child of Array.from(document.body.children)) {
    if (child.tagName === 'SCRIPT' || child.classList.contains('theme-wipe')) continue;
    const copy = child.cloneNode(true) as Element;
    const originals = [child, ...Array.from(child.querySelectorAll('*'))];
    const copies = [copy, ...Array.from(copy.querySelectorAll('*'))];
    originals.forEach((orig, i) => {
      const twin = copies[i];
      if (!twin) return;
      if (orig.scrollTop || orig.scrollLeft) scrolled.push([twin, orig.scrollTop, orig.scrollLeft]);
      if (orig instanceof HTMLInputElement || orig instanceof HTMLTextAreaElement || orig instanceof HTMLSelectElement) {
        (twin as typeof orig).value = orig.value;
        if (orig instanceof HTMLInputElement) (twin as HTMLInputElement).checked = orig.checked;
      } else if (orig instanceof HTMLVideoElement && orig.videoWidth) {
        const still = document.createElement('canvas');
        still.width = orig.videoWidth;
        still.height = orig.videoHeight;
        still.className = orig.className;
        still.style.cssText = orig.style.cssText;
        try {
          still.getContext('2d')?.drawImage(orig, 0, 0);
          twin.replaceWith(still);
        } catch {
          /* cross-origin video: keep the clone (shows its poster) */
        }
      } else if (orig instanceof HTMLCanvasElement && orig.width && orig.height) {
        try {
          (twin as HTMLCanvasElement).getContext('2d')?.drawImage(orig, 0, 0);
        } catch {
          /* tainted canvas: the copy shows it blank for a moment */
        }
      }
    });
    page.appendChild(copy);
  }

  const renamed = new Map<string, string>();
  page.querySelectorAll('svg [id]').forEach((el) => {
    const next = `${el.id}--wipe`;
    renamed.set(el.id, next);
    el.id = next;
  });
  if (renamed.size) {
    const ref = /#([^\s)"']+)/g;
    page.querySelectorAll('svg, svg *').forEach((el) => {
      for (const name of ID_REF_ATTRS) {
        const value = el.getAttribute(name);
        if (value?.includes('#')) {
          el.setAttribute(name, value.replace(ref, (m, id: string) => (renamed.has(id) ? `#${renamed.get(id)}` : m)));
        }
      }
    });
  }

  layer.appendChild(page);
  const afterMount = () => {
    layer.scrollTop = window.scrollY;
    layer.scrollLeft = window.scrollX;
    for (const [el, top, left] of scrolled) {
      el.scrollTop = top;
      el.scrollLeft = left;
    }
  };
  return { layer, afterMount };
}

function animate(ms: number, frame: (t: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      frame(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

let running: HTMLDivElement | null = null;

/**
 * Animated theme switch, anchored on the button:
 *  - to light: the light bursts out of the button and pushes the dark away;
 *  - to dark: the light is sucked back into the button.
 * The old look is a still copy of the screen laid over the live page (which
 * switches at once); a circle opening or closing through that copy does the
 * effect. Everything on screen is real page content the whole time, so text
 * never disappears, and it behaves the same in every browser. Instant with
 * reduced motion.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => setTheme(currentTheme()), []);

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const from = currentTheme();
    const next: Theme = from === 'dark' ? 'light' : 'dark';

    // A second click mid-animation: finish the first one immediately.
    running?.remove();
    running = null;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme(next);
      setTheme(next);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    // Cover the screen with the old look BEFORE switching, so not a single frame flips.
    const { layer, afterMount } = snapshotLayer(from);
    const toLight = next === 'light';
    const at = `at ${x}px ${y}px`;
    const setShape = (r: number) => {
      if (toLight) {
        // A hole in the old (dark) copy grows out of the button, revealing the light page.
        const mask = `radial-gradient(circle ${at}, transparent ${r}px, #000 ${r + 0.5}px)`;
        layer.style.maskImage = mask;
        layer.style.setProperty('-webkit-mask-image', mask);
      } else {
        // The old (light) copy shrinks into the button, revealing the dark page.
        layer.style.clipPath = `circle(${r}px ${at})`;
      }
    };
    setShape(toLight ? 0 : radius);
    document.body.appendChild(layer);
    afterMount();
    running = layer;

    applyTheme(next);
    setTheme(next);

    const done = toLight
      ? animate(PUSH_MS, (t) => setShape(easeOut(t) * radius))
      : animate(SUCK_MS, (t) => setShape((1 - easeIn(t)) * radius));
    done.then(() => {
      layer.remove();
      if (running === layer) running = null;
    });
  };

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border
                  bg-surface text-gold transition-colors hover:border-gold/50 ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ y: 14, rotate: -90, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -14, rotate: 90, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="flex"
        >
          {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
