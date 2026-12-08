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

type ViewMode = 'exterior' | 'cabin';

/** Branded photos: shown only where 3D is unavailable (no WebGL, model failed to load). */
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
  /** The 3D stage mounts shortly before the showroom scrolls into view. */
  const [orbitMounted, setOrbitMounted] = useState(false);
  /** Vehicle whose model is loaded and on stage. */
  const [readyVehicle, setReadyVehicle] = useState<VehicleType | null>(null);
  /** WebGL or the model download failed: show the branded photo instead. */
  const [use3D, setUse3D] = useState(true);
  const orbitRef = useRef<VehicleOrbitHandle | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, lastX: 0, lastY: 0 });

  const currentFleet = FLEET.find((f) => f.type === selectedVehicle) ?? FLEET[0];
  const modelShown = readyVehicle !== null;
  const loadingModel = use3D && readyVehicle !== selectedVehicle;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || orbitMounted || !use3D) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOrbitMounted(true);
          io.disconnect();
        }
      },
      { rootMargin: '400px 0px' }
    );
    io.observe(stage);
    return () => io.disconnect();
  }, [viewMode, orbitMounted, use3D]);

  useEffect(() => {
    if (viewMode !== 'exterior') {
      setOrbitMounted(false);
      setReadyVehicle(null);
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

  // Drag (or swipe sideways) walks around the model; vertical swipes still scroll the page.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!use3D) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    orbitRef.current?.grab();
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    orbitRef.current?.drag(e.clientX - d.lastX, e.clientY - d.lastY);
    d.lastX = e.clientX;
    d.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // already released
    }
    drag.current.active = false;
    orbitRef.current?.release();
    setIsDragging(false);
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

      {/* 3D showroom stage + controls */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="min-w-0 lg:col-span-8">
          {viewMode === 'exterior' || !cabinLayout ? (
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative aspect-[16/9] w-full touch-pan-y select-none overflow-hidden rounded-2xl border border-border bg-[radial-gradient(ellipse_at_50%_62%,#1b2840_0%,#111b2e_38%,#0B1220_75%)] ${
                use3D ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
              }`}
              aria-label={`${currentFleet.name} in White Wheels livery. Drag to walk around it in 3D.`}
            >
              {use3D ? (
                <>
                  {orbitMounted && (
                    <VehicleOrbit3D
                      vehicle={selectedVehicle}
                      active
                      controlRef={orbitRef}
                      onReady={setReadyVehicle}
                      onUnavailable={() => setUse3D(false)}
                      className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out ${
                        modelShown ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  )}
                  {loadingModel && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="flex items-center gap-2 rounded-full bg-[#0B1220]/70 px-4 py-2 text-xs font-medium text-[#E2E8F0] backdrop-blur-sm">
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-gold border-t-transparent" />
                        Loading {currentFleet.name}
                      </span>
                    </div>
                  )}
                  <p className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-[#0B1220]/55 px-2.5 py-1 text-[11px] text-[#E2E8F0] backdrop-blur-sm sm:bottom-4 sm:left-5 sm:bg-transparent sm:p-0 sm:text-sm sm:text-[#E2E8F0]/80 sm:backdrop-blur-none">
                    <span className="sm:hidden">Swipe to walk around</span>
                    <span className="hidden sm:inline">Drag to walk around the vehicle in 3D</span>
                  </p>
                </>
              ) : (
                <div className="relative h-full w-full">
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
                  <VehicleLivery vehicle={selectedVehicle} flipped={false} />
                </div>
              )}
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
