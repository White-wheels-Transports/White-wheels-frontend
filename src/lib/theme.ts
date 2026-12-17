/**
 * Theme constants with no dependencies. Kept apart from ThemeToggle so the root
 * layout (every page) can inline the init script without pulling the toggle's
 * animation library into the shared bundle.
 */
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
