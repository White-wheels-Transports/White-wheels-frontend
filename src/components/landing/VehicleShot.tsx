'use client';

import { useEffect, useRef, useState } from 'react';
import type { VehicleType } from '@/types/booking';
import { VehicleScene } from './VehicleScene';

type SceneKind = 'sedan' | 'van' | 'highvan' | 'coach' | 'courier';

interface Props {
  vehicle: VehicleType;
  /** Drawing used if the 3D model can't be shown (no WebGL, model failed). */
  fallback: SceneKind;
  alt: string;
  /** Render size in CSS px; the picture is letterboxed into the card. */
  width: number;
  height: number;
}

/**
 * A realistic studio picture of a fleet vehicle, rendered from its 3D model
 * once the card comes near the screen (three.js loads only then).
 */
export function VehicleShot({ vehicle, fallback, alt, width, height }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const load = () => {
      import('@/components/three/vehicleSnapshot')
        .then(({ getVehicleSnapshot }) => getVehicleSnapshot(vehicle, width, height))
        .then((url) => !cancelled && setSrc(url))
        .catch(() => !cancelled && setFailed(true));
    };
    if (!('IntersectionObserver' in window)) {
      load();
      return () => void (cancelled = true);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '400px 0px' }
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [vehicle, width, height]);

  if (failed) return <VehicleScene kind={fallback} />;

  return (
    <div
      ref={ref}
      className="relative h-full w-full bg-[radial-gradient(ellipse_at_50%_85%,rgba(245,196,107,0.16),transparent_60%),linear-gradient(to_bottom,#1c1c1c,#0b0b0b)]"
    >
      {/* Floor line under the vehicle */}
      <div className="absolute inset-x-6 bottom-[14%] h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent" />
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a rendered data URL, nothing to optimise
        <img
          src={src}
          alt={alt}
          className="absolute inset-0 h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 animate-pulse bg-white/[0.02]" aria-hidden />
      )}
    </div>
  );
}
