'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { FLEET, type VehicleType } from '@/types/booking';
import { useBookingStore } from '@/store/booking';
import { VehicleLivery } from './VehicleLivery';
import type { VehicleOrbitHandle } from '@/components/three/VehicleOrbit3D';

// Three.js loads only when the showroom approaches the viewport.
const VehicleOrbit3D = dynamic(
  () => import('@/components/three/VehicleOrbit3D').then((m) => m.VehicleOrbit3D),
  { ssr: false }
);

/** Horizontal px a drag must travel before the photo hands off to the 3D view. */
const HANDOFF_PX = 6;

type ViewMode = 'exterior' | 'cabin';

const VEHICLE_IMAGES: Record<VehicleType, string> = {
  car: '/images/fleet/camry.jpg',
  bus_hiace: '/images/fleet/hiace-14.jpg',
  bus_hiace_18: '/images/fleet/hiace-18.jpg',
  bus_coaster: '/images/fleet/coaster.jpg',
  bike: '/images/fleet/courier-bike.jpg',
};

const CABIN_LAYOUTS: Record<
  Exclude<VehicleType, 'bike'>,
  { rows: number[]; label: string }
> = {
  car: { rows: [2, 2], label: 'Executive 4-passenger leather cabin' },
  bus_hiace: { rows: [2, 3, 3, 3, 3], label: '14-passenger commuter cabin' },
  bus_hiace_18: { rows: [3, 3, 3, 3, 3, 3], label: '18-passenger high-roof cabin' },
  bus_coaster: { rows: [3, 3, 3, 3, 3, 3, 3, 3, 4], label: '28-passenger executive coach cabin' },
};

export function FleetShowroomReal() {
  const router = useRouter();
  const setField = useBookingStore((s) => s.setField);

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>('car');
  const [viewMode, setViewMode] = useState<ViewMode>('exterior');
  const [groupSize, setGroupSize] = useState<number>(4);
  const [isDragging, setIsDragging] = useState(false);
  /** 3D twin: mounted near the viewport, ready once its first frame is drawn. */
  const [orbitMounted, setOrbitMounted] = useState(false);
  /** Vehicle whose 3D model is loaded and drawn (hand-off only goes to that one). */
  const [readyVehicle, setReadyVehicle] = useState<VehicleType | null>(null);
  const [show3D, setShow3D] = useState(false);
  const orbitRef = useRef<VehicleOrbitHandle | null>(null);
  const orbitReadyRef = useRef(false);
  orbitReadyRef.current = readyVehicle === selectedVehicle;

  const stageRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  /** Starts the animation loop if it is idle (set by the effect below). */
  const wakeRef = useRef<() => void>(() => undefined);

  const motion = useRef({
    dragging: false,
    startX: 0,
    startY: 0,
    targetRx: 0,
    targetRy: 0,
    targetPanX: 0,
    currRx: 0,
    currRy: 0,
    currPanX: 0,
    sx: 50,
    sy: 50,
    lastX: 0,
    lastY: 0,
    /** This drag is driving the 3D view rather than tilting the photo. */
    handedOff: false,
  });

  const currentFleet = FLEET.find((f) => f.type === selectedVehicle) ?? FLEET[0];

  // Spring-damped 3D perspective & turntable pan on the real vehicle photo.
  // The loop runs only while the photo is moving and on screen, and its
  // damping is time-based so it feels the same at 60, 120 or 144 Hz.
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTime = 0;
    let visible = true;
    let lastSheen = '';

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
      lastTime = now;
      const m = motion.current;
      // Equivalent to the previous per-frame 0.16 / 0.08 at 60 Hz
      const damp = 1 - Math.exp(-(m.dragging ? 10.5 : 5) * dt);
      m.currRx += (m.targetRx - m.currRx) * damp;
      m.currRy += (m.targetRy - m.currRy) * damp;
      m.currPanX += (m.targetPanX - m.currPanX) * damp;

      if (cardRef.current) {
        cardRef.current.style.transform = `perspective(1100px) translate3d(${m.currPanX.toFixed(
          2
        )}px, 0, 0) rotateX(${m.currRx.toFixed(2)}deg) rotateY(${m.currRy.toFixed(
          2
        )}deg) scale(1.07)`;
      }

      // Only repaint the sheen gradient when the pointer actually moved
      const sheen = `radial-gradient(circle at ${m.sx.toFixed(1)}% ${m.sy.toFixed(
        1
      )}%, rgba(250,172,24,0.18), transparent 55%)`;
      if (sheenRef.current && sheen !== lastSheen) {
        sheenRef.current.style.background = sheen;
        lastSheen = sheen;
      }

      const settled =
        Math.abs(m.targetRx - m.currRx) < 0.01 &&
        Math.abs(m.targetRy - m.currRy) < 0.01 &&
        Math.abs(m.targetPanX - m.currPanX) < 0.05;
      if (visible && (m.dragging || !settled)) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };

    const wake = () => {
      if (!rafId && visible) rafId = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    if (stageRef.current) io.observe(stageRef.current);

    wake();
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      wakeRef.current = () => undefined;
    };
    // Re-attach when the stage element is swapped (exterior <-> cabin view).
  }, [viewMode, selectedVehicle]);

  // Build the 3D twin shortly before the showroom scrolls into view, so the
  // first drag hands off instantly. It goes away with the stage (cabin view).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || orbitMounted) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOrbitMounted(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px 0px' }
    );
    io.observe(stage);
    return () => io.disconnect();
  }, [viewMode, orbitMounted]);

  useEffect(() => {
    if (viewMode !== 'exterior') {
      setOrbitMounted(false);
      setReadyVehicle(null);
      setShow3D(false);
    }
  }, [viewMode]);

  // Phones show the vehicle tabs as one swipeable row: keep the active tab in
  // view (scrolls the row only, never the page) when the slider switches vehicle.
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    const left = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
    row.scrollTo({ left, behavior: 'smooth' });
  }, [selectedVehicle]);

  const handleGroupSizeChange = (size: number) => {
    setGroupSize(size);
    if (size <= 4) setSelectedVehicle('car');
    else if (size <= 14) setSelectedVehicle('bus_hiace');
    else if (size <= 18) setSelectedVehicle('bus_hiace_18');
    else setSelectedVehicle('bus_coaster');
  };

  const handleSelectVehicle = (type: VehicleType) => {
    setSelectedVehicle(type);
    setShow3D(false);
    if (type === 'bike') {
      setViewMode('exterior');
      setGroupSize(1);
    } else {
      const info = FLEET.find((f) => f.type === type);
      if (info && groupSize > info.maxCapacity) {
        setGroupSize(info.maxCapacity);
      } else if (type === 'bus_hiace' && groupSize <= 4) {
        setGroupSize(10);
      } else if (type === 'bus_hiace_18' && groupSize <= 14) {
        setGroupSize(16);
      } else if (type === 'bus_coaster' && groupSize <= 18) {
        setGroupSize(24);
      }
    }
  };

  const handleReserveClick = () => {
    if (selectedVehicle === 'bike') {
      router.push('/courier');
      return;
    }
    setField('bookingType', 'ride');
    setField('groupSize', groupSize);
    setField('fleet', { [selectedVehicle]: 1 });
    router.push('/bookings/new');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const m = motion.current;
    m.dragging = true;
    m.startX = m.lastX = e.clientX;
    m.startY = m.lastY = e.clientY;
    m.handedOff = false;
    setIsDragging(true);
    wakeRef.current();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const m = motion.current;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    m.sx = px * 100;
    m.sy = py * 100;
    wakeRef.current();

    if (m.dragging) {
      const dx = e.clientX - m.startX;
      const dy = e.clientY - m.startY;

      // Walk around the vehicle: the photo hands off to its live 3D twin
      if (!m.handedOff && orbitReadyRef.current && orbitRef.current && Math.abs(dx) > HANDOFF_PX) {
        m.handedOff = true;
        orbitRef.current.grab();
        setShow3D(true);
        m.targetRx = m.targetRy = m.targetPanX = 0;
      }
      if (m.handedOff) {
        orbitRef.current?.drag(e.clientX - m.lastX, e.clientY - m.lastY);
        m.lastX = e.clientX;
        m.lastY = e.clientY;
        return;
      }

      // No WebGL (or still loading): tilt the photo instead
      m.targetRy = Math.max(-18, Math.min(18, dx * 0.09));
      m.targetRx = Math.max(-8, Math.min(8, -dy * 0.06));
      m.targetPanX = Math.max(-28, Math.min(28, dx * 0.12));
      return;
    }

    // Subtle hover parallax
    m.targetRx = (0.5 - py) * 5;
    m.targetRy = (px - 0.5) * 7;
    m.targetPanX = (px - 0.5) * -10;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = motion.current;
    if (m.dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (m.handedOff) orbitRef.current?.release();
      m.dragging = false;
      m.handedOff = false;
      m.targetRx = 0;
      m.targetRy = 0;
      m.targetPanX = 0;
      setIsDragging(false);
      wakeRef.current();
    }
  };

  const handlePointerLeave = () => {
    if (!motion.current.dragging) {
      motion.current.targetRx = 0;
      motion.current.targetRy = 0;
      motion.current.targetPanX = 0;
      wakeRef.current();
    }
  };

  const cabinLayout =
    selectedVehicle !== 'bike' ? CABIN_LAYOUTS[selectedVehicle] : null;

  return (
    <div className="space-y-8">
      {/* Connected Segmented Vehicle Tabs + Exterior/Cabin View Switch */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          ref={tabsRef}
          role="tablist"
          aria-label="Select vehicle"
          className="scrollbar-hidden relative -mx-6 flex max-w-[100vw] snap-x gap-1 overflow-x-auto border-y border-border bg-surface p-1 px-6 sm:mx-0 sm:inline-flex sm:max-w-full sm:flex-wrap sm:rounded-xl sm:border sm:px-1"
        >
          {FLEET.map((vehicle) => {
            const active = selectedVehicle === vehicle.type;
            return (
              <button
                key={vehicle.type}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => handleSelectVehicle(vehicle.type)}
                className={`shrink-0 snap-start whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  active
                    ? 'bg-gold text-[#0B1220]'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {vehicle.name}
              </button>
            );
          })}
        </div>

        {selectedVehicle !== 'bike' && (
          <div
            role="group"
            aria-label="Vehicle perspective"
            className="inline-flex self-start rounded-xl border border-border bg-surface p-1 lg:self-auto"
          >
            <button
              type="button"
              onClick={() => setViewMode('exterior')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                viewMode === 'exterior'
                  ? 'bg-surface-raised text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Exterior view
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cabin')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                viewMode === 'cabin'
                  ? 'bg-surface-raised text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Inside the cabin
            </button>
          </div>
        )}
      </div>

      {/* Main Photorealistic Interactive Stage + Controls */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="min-w-0 lg:col-span-8">
          {viewMode === 'exterior' || !cabinLayout ? (
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              className={`group relative aspect-[16/9] w-full touch-pan-y select-none overflow-hidden rounded-2xl border border-border bg-[#0B1220] ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div
                ref={cardRef}
                className="relative h-full w-full will-change-transform"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={selectedVehicle}
                  src={VEHICLE_IMAGES[selectedVehicle]}
                  alt={currentFleet.name}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover"
                />
                {/* White Wheels livery on the vehicle body (moves with the photo) */}
                <VehicleLivery vehicle={selectedVehicle} flipped={false} />
              </div>

              {/* Live 3D twin: takes over while dragging, glides home, then fades back to the photo */}
              {orbitMounted && (
                <VehicleOrbit3D
                  vehicle={selectedVehicle}
                  active={show3D}
                  controlRef={orbitRef}
                  onReady={setReadyVehicle}
                  onHome={() => setShow3D(false)}
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out ${
                    show3D ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}

              {/* Dynamic studio light sheen following drag/pointer */}
              <div
                ref={sheenRef}
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                aria-hidden="true"
              />

              <p className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-[#0B1220]/55 px-2.5 py-1 text-[11px] text-[#E2E8F0] backdrop-blur-sm sm:bottom-4 sm:left-5 sm:bg-transparent sm:p-0 sm:text-sm sm:text-[#E2E8F0]/80 sm:backdrop-blur-none">
                <span className="sm:hidden">Swipe to walk around</span>
                <span className="hidden sm:inline">Drag to walk around the vehicle in 3D</span>
              </p>
            </div>
          ) : (
            /* Interactive Architectural Cabin Seat Layout */
            <div className="flex min-h-[340px] flex-col justify-between rounded-2xl border border-border bg-surface p-6 sm:min-h-[420px] sm:p-8">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <p className="font-display text-lg font-semibold text-white">
                    {cabinLayout.label}
                  </p>
                  <p className="text-sm text-gray-400">
                    Front windshield at left, occupied passenger seats highlighted in gold
                  </p>
                </div>
                <span className="font-display text-lg font-bold tabular-nums text-gold">
                  {groupSize} / {currentFleet.maxCapacity} seats
                </span>
              </div>

              <div className="my-6 overflow-x-auto">
                <div className="mx-auto flex min-w-[440px] items-center gap-4 rounded-3xl border border-border bg-surface-raised/60 px-6 py-6">
                  <div className="flex flex-col items-center justify-center border-r border-border pr-5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-xs font-semibold text-gray-400">
                      Driver
                    </div>
                  </div>

                  <div className="flex flex-1 items-center justify-around gap-3">
                    {(() => {
                      let seatCounter = 0;
                      return cabinLayout.rows.map((seatsInRow, rowIdx) => (
                        <div key={rowIdx} className="flex flex-col gap-2">
                          {Array.from({ length: seatsInRow }).map((_, sIdx) => {
                            seatCounter += 1;
                            const occupied = seatCounter <= groupSize;
                            return (
                              <div
                                key={sIdx}
                                title={`Seat ${seatCounter}`}
                                className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors duration-200 ${
                                  occupied
                                    ? 'border-gold bg-gold text-[#0B1220]'
                                    : 'border-border bg-surface text-gray-400'
                                }`}
                              >
                                {seatCounter}
                              </div>
                            );
                          })}
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>

              <p className="text-sm text-gray-400">
                Use the passenger slider to adjust your group size and watch seats allocate live.
              </p>
            </div>
          )}
        </div>

        {/* Details & Live Group-Size Seat Allocator */}
        <div className="flex flex-col justify-between space-y-8 lg:col-span-4">
          <div className="space-y-3">
            <h3 className="font-display text-2xl font-semibold tracking-tight text-white">
              {currentFleet.name}
            </h3>
            <p className="text-base leading-relaxed text-gray-300">
              {currentFleet.description}
            </p>
          </div>

          {selectedVehicle !== 'bike' ? (
            <div className="space-y-4 border-y border-border py-6">
              <div className="flex items-baseline justify-between">
                <label htmlFor="group-size-slider" className="text-sm font-medium text-white">
                  Passengers in your group
                </label>
                <span className="font-display text-2xl font-bold tabular-nums text-gold">
                  {groupSize} / {currentFleet.maxCapacity}
                </span>
              </div>
              <input
                id="group-size-slider"
                type="range"
                min={1}
                max={28}
                value={groupSize}
                onChange={(e) => handleGroupSizeChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-[#FAAC18]"
              />
              <p className="text-sm text-gray-400">
                Slide to match your headcount. Switch to Inside the cabin to preview seating.
              </p>
            </div>
          ) : (
            <div className="space-y-2 border-y border-border py-6">
              <p className="text-sm font-medium text-white">
                Escrow payment protection
              </p>
              <p className="text-sm leading-relaxed text-gray-400">
                Full payment is held until your recipient confirms handoff with a private delivery code.
              </p>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={handleReserveClick}
              className="w-full rounded-xl bg-gold px-6 py-4 text-base font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d]"
            >
              {selectedVehicle === 'bike'
                ? 'Dispatch a parcel'
                : `Reserve ${currentFleet.name}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
