'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Interactive In-Vehicle Cockpit Hero Stage.
 * Plays a real looping POV driving video that follows the site theme:
 * - dark:  /videos/hero-drive.mp4      poster /images/hero-cockpit.jpg
 * - light: /videos/hero-drive-day.mp4  poster /images/hero-cockpit-day.jpg
 * Until the daytime clip exists in public/, light mode keeps the night clip.
 *
 * Interactive steering feel:
 * - Subtle pointer parallax when hovering
 * - Click/touch & drag left/right to gently steer/shift lanes with smooth
 *   3D yaw, banking roll, and spring-back automotive suspension damping.
 */
const HERO_MEDIA = {
  night: { video: '/videos/hero-drive.mp4', poster: '/images/hero-cockpit.jpg' },
  day: { video: '/videos/hero-drive-day.mp4', poster: '/images/hero-cockpit-day.jpg' },
} as const;

/** Tracks the html.light / html.dark class set by the theme toggle. */
function useIsLightTheme() {
  const [isLight, setIsLight] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setIsLight(root.classList.contains('light'));
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return isLight;
}

export function CabinHeroStage() {
  const isLight = useIsLightTheme();
  const [dayAvailable, setDayAvailable] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Only switch to the daytime clip once we know it is deployed.
  useEffect(() => {
    if (!isLight || dayAvailable) return;
    let cancelled = false;
    Promise.all([
      fetch(HERO_MEDIA.day.video, { method: 'HEAD' }),
      fetch(HERO_MEDIA.day.poster, { method: 'HEAD' }),
    ])
      .then((res) => !cancelled && res.every((r) => r.ok) && setDayAvailable(true))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLight, dayAvailable]);

  const media = isLight && dayAvailable ? HERO_MEDIA.day : HERO_MEDIA.night;

  // New clip: show its poster until the video is ready again.
  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [media.video]);

  const dragState = useRef({
    active: false,
    startX: 0,
    startY: 0,
    steerX: 0, // -1 .. +1 lane shift impulse
    steerY: 0,
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTime = 0;
    let visible = true;
    let hoverX = 0;
    let hoverY = 0;
    let currX = 0;
    let currY = 0;
    let currRoll = 0;
    let currYaw = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (dragState.current.active) {
        const dx = (e.clientX - dragState.current.startX) / (window.innerWidth * 0.25);
        const dy = (e.clientY - dragState.current.startY) / (window.innerHeight * 0.25);
        dragState.current.steerX = Math.max(-1, Math.min(1, dx));
        dragState.current.steerY = Math.max(-1, Math.min(1, dy));
        wake();
        return;
      }
      hoverX = (e.clientX / window.innerWidth - 0.5) * -14;
      hoverY = (e.clientY / window.innerHeight - 0.5) * -8;
      wake();
    };

    const onPointerUp = () => {
      if (dragState.current.active) {
        dragState.current.active = false;
        dragState.current.steerX = 0;
        dragState.current.steerY = 0;
        setIsDragging(false);
        wake(); // spring back to centre
      }
    };

    // Runs only while something is moving and the hero is on screen; it used to
    // rewrite the full-screen transform every frame forever, even scrolled away.
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
      lastTime = now;
      const targetX = dragState.current.active
        ? dragState.current.steerX * 42
        : hoverX;
      const targetY = dragState.current.active
        ? dragState.current.steerY * 14
        : hoverY;
      // Subtle cabin banking roll + 3D yaw when steering left/right
      const targetRoll = dragState.current.active ? dragState.current.steerX * 1.9 : 0;
      const targetYaw = dragState.current.active ? dragState.current.steerX * -4.5 : 0;

      // Same feel as the old per-frame 0.14 / 0.065 at 60 Hz, but frame-rate
      // independent, so 120/144 Hz screens are not twice as twitchy.
      const damping = 1 - Math.exp(-(dragState.current.active ? 9 : 4) * dt);
      currX += (targetX - currX) * damping;
      currY += (targetY - currY) * damping;
      currRoll += (targetRoll - currRoll) * damping;
      currYaw += (targetYaw - currYaw) * damping;

      wrap.style.transform = `perspective(1200px) translate3d(${currX.toFixed(2)}px, ${currY.toFixed(2)}px, 0) rotateY(${currYaw.toFixed(2)}deg) rotateZ(${currRoll.toFixed(2)}deg) scale(1.09)`;

      const settled =
        Math.abs(targetX - currX) < 0.05 &&
        Math.abs(targetY - currY) < 0.05 &&
        Math.abs(targetRoll - currRoll) < 0.005 &&
        Math.abs(targetYaw - currYaw) < 0.005;
      if (visible && (dragState.current.active || !settled)) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };

    function wake() {
      if (!rafId && visible) rafId = requestAnimationFrame(tick);
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    io.observe(wrap);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    wake();

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  // Pause the looping video while the hero is scrolled away or the tab is hidden.
  useEffect(() => {
    const video = videoRef.current;
    const wrap = wrapRef.current;
    if (!video || !wrap) return;
    // React never writes the `muted` ATTRIBUTE into server-rendered HTML, and
    // iOS/Android only autoplay videos that are muted (and inline). Force both
    // before asking to play, or phones just show the still photo.
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    let onScreen = true;
    const sync = () => {
      if (onScreen && !document.hidden) void video.play().catch(() => undefined);
      else video.pause();
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    io.observe(wrap);
    document.addEventListener('visibilitychange', sync);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [videoFailed, media.video]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not hijack clicks on links/buttons inside the hero
    const target = e.target as HTMLElement;
    if (target.closest('a, button')) return;
    dragState.current.active = true;
    dragState.current.startX = e.clientX;
    dragState.current.startY = e.clientY;
    setIsDragging(true);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      className={`absolute inset-0 overflow-hidden bg-background select-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      aria-hidden="true"
    >
      <div
        ref={wrapRef}
        className="relative h-full w-full scale-[1.09] will-change-transform"
      >
        {/* Instant first-paint cockpit photograph */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.poster}
          alt=""
          fetchPriority="high"
          decoding="async"
          draggable={false}
          className={`h-full w-full object-cover object-center transition-opacity duration-500 ${
            videoReady ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* True looping POV driving video */}
        {!videoFailed && (
          <video
            key={media.video}
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={media.poster}
            onCanPlay={() => setVideoReady(true)}
            onLoadedData={() => setVideoReady(true)}
            onPlaying={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <source src={media.video} type="video/mp4" />
          </video>
        )}
      </div>

      {/* Light theme keeps the footage vivid and only lays pearl where text sits;
          dark theme keeps the original midnight scrims. */}
      {/* Top band: navigation legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-background/90 via-background/45 to-transparent dark:h-36 dark:from-[#0B1220]/75 dark:via-[#0B1220]/30" />
      {/* Desktop: soft pearl fade behind the headline column */}
      <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-background/75 via-background/25 to-transparent lg:block dark:hidden" />
      {/* Lower horizon: headline contrast (WCAG AA in both themes) */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background from-[6%] via-background/70 via-[34%] to-transparent to-[68%] dark:from-[#0B1220] dark:from-0% dark:via-[#0B1220]/45 dark:via-50% dark:to-100%" />
    </div>
  );
}
