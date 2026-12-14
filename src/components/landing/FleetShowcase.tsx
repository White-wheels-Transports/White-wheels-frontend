'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Boxes,
  BusFront,
  CarFront,
  Package,
  PackageCheck,
  PartyPopper,
  PlaneTakeoff,
  Route,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { cloudinaryUrl, listVehicleTypes, type VehicleTypeSummary } from '@/lib/api/vehicle-types';
import { ROUTES } from '@/lib/constants';
import type { VehicleType } from '@/types/booking';
import { VehicleShot } from './VehicleShot';

/* ─── Copy per vehicle (keyed by backend slug) ─────────────────── */

type Shape = 'sedan' | 'van' | 'highvan' | 'coach';

/** `UseIcon` illustrates what the vehicle is best for. */
const PRESENTATION: Record<string, { shape: Shape; idealFor: string; UseIcon: LucideIcon }> = {
  car: { shape: 'sedan', idealFor: 'Airport runs & executive trips', UseIcon: PlaneTakeoff },
  bus_hiace: { shape: 'van', idealFor: 'Family, church & office groups', UseIcon: UsersRound },
  bus_hiace_18: { shape: 'highvan', idealFor: 'Larger groups, tours & staff buses', UseIcon: UsersRound },
  bus_coaster: { shape: 'coach', idealFor: 'Weddings, tours & big events', UseIcon: PartyPopper },
};

/** Shown until the API answers (mirrors the backend seed). */
const FALLBACK_FLEET: VehicleTypeSummary[] = [
  { id: 'car', slug: 'car', name: 'Car', description: 'Chauffeur-driven saloon car', seatCapacity: 4, maxQuantity: 4, isActive: true, sortOrder: 0, imageFolder: 'car' },
  { id: 'bus_hiace', slug: 'bus_hiace', name: 'Toyota Hiace bus (14-seater)', description: 'Chauffeur-driven Toyota Hiace, 14 seats', seatCapacity: 14, maxQuantity: null, isActive: true, sortOrder: 1, imageFolder: 'toyota-hiace' },
  { id: 'bus_hiace_18', slug: 'bus_hiace_18', name: 'Toyota Hiace bus (18-seater)', description: 'Chauffeur-driven high-roof Toyota Hiace, 18 seats', seatCapacity: 18, maxQuantity: null, isActive: true, sortOrder: 1, imageFolder: 'toyota-hiace-18' },
  { id: 'bus_coaster', slug: 'bus_coaster', name: 'Coaster bus', description: 'Chauffeur-driven 28-seater coach', seatCapacity: 28, maxQuantity: null, isActive: true, sortOrder: 2, imageFolder: 'bus_coaster' },
];

const shapeFor = (v: VehicleTypeSummary): Shape =>
  PRESENTATION[v.slug]?.shape ?? (v.seatCapacity <= 6 ? 'sedan' : v.seatCapacity <= 14 ? 'van' : v.seatCapacity <= 18 ? 'highvan' : 'coach');

const MODEL_FOR_SHAPE: Record<Shape, VehicleType> = {
  sedan: 'car',
  van: 'bus_hiace',
  highvan: 'bus_hiace_18',
  coach: 'bus_coaster',
};

/** The 3D model pictured on a card: by slug, else by body shape. */
const modelFor = (v: VehicleTypeSummary, shape: Shape): VehicleType =>
  (Object.values(MODEL_FOR_SHAPE) as string[]).includes(v.slug) ? (v.slug as VehicleType) : MODEL_FOR_SHAPE[shape];

/* ─── Seat diagram: one dot per seat ───────────────────────────── */

function SeatDiagram({ seats }: { seats: number }) {
  const shown = Math.min(seats, 40);
  return (
    <div className="flex flex-wrap gap-[3px]" aria-label={`${seats} seats`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="h-[7px] w-[7px] rounded-[2px] bg-gold/80" />
      ))}
    </div>
  );
}

/* ─── Vehicle card ─────────────────────────────────────────────── */

function VehicleCard({ vehicle, index }: { vehicle: VehicleTypeSummary; index: number }) {
  const photo = vehicle.images?.exterior?.[0];
  const cloud = vehicle.images?.cloud_name;
  const shape = shapeFor(vehicle);
  const FleetIcon = shape === 'sedan' ? CarFront : BusFront;
  const noun = shape === 'sedan' ? 'cars' : 'buses';
  const availability =
    vehicle.maxQuantity === null
      ? `Book as many ${noun} as you need`
      : `Up to ${vehicle.maxQuantity} ${vehicle.maxQuantity === 1 ? noun.replace(/e?s$/, '') : noun} per booking`;
  const presentation = PRESENTATION[vehicle.slug];

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, delay: index * 0.08 }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-gold/40"
    >
      {photo && cloud ? (
        <div className="relative h-44 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary serves optimised images */}
          <img
            src={cloudinaryUrl(cloud, photo.public_id, 'f_auto,q_auto,w_560,h_224,c_fill,g_auto')}
            alt={photo.alt_text || vehicle.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
      ) : (
        <div className="relative h-44 overflow-hidden">
          <VehicleShot vehicle={modelFor(vehicle, shape)} fallback={shape} alt={vehicle.name} width={480} height={176} />
        </div>
      )}

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{vehicle.name}</h3>
          <span className="shrink-0 text-xs font-semibold text-gold">{vehicle.seatCapacity} seats</span>
        </div>
        <div className="mt-2.5">
          <SeatDiagram seats={vehicle.seatCapacity} />
        </div>

        <ul className="mt-4 space-y-1.5 text-[13px] text-gray-400">
          <li className="flex items-center gap-2">
            <FleetIcon size={15} strokeWidth={1.75} className="shrink-0 text-gold" />
            {availability}
          </li>
          {presentation && (
            <li className="flex items-center gap-2">
              <presentation.UseIcon size={15} strokeWidth={1.75} className="shrink-0 text-gold" />
              {presentation.idealFor}
            </li>
          )}
        </ul>

        {/* mt-auto keeps every card's link on the same line */}
        <Link
          href={`${ROUTES.NEW_BOOKING}?vehicle=${encodeURIComponent(vehicle.slug)}`}
          className="mt-auto inline-flex items-center gap-1.5 self-start pt-5 text-sm font-semibold text-gold transition-colors hover:text-yellow-300"
        >
          Book this vehicle
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </motion.article>
  );
}

/* ─── Courier card ─────────────────────────────────────────────── */

function CourierCard() {
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, delay: 0.25 }}
      className="group mt-5 grid overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-gold/40 md:grid-cols-[260px_minmax(0,1fr)_auto]"
    >
      <div className="relative h-40 overflow-hidden md:h-full md:min-h-[10rem]">
        <VehicleShot vehicle="bike" fallback="courier" alt="White Wheels courier bike" width={360} height={200} />
      </div>
      <div className="p-5">
        <div className="flex items-center gap-2">
          <Package size={16} className="text-gold" />
          <h3 className="text-base font-bold text-white">Courier & parcels</h3>
        </div>
        <p className="mt-1 text-[13px] text-gray-400">Door-to-door delivery, booked separately from group rides.</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-gray-400">
          <li className="flex items-center gap-1.5"><Route size={15} strokeWidth={1.75} className="text-gold" /> Pickup to drop-off</li>
          <li className="flex items-center gap-1.5"><Boxes size={15} strokeWidth={1.75} className="text-gold" /> Small, medium or large</li>
          <li className="flex items-center gap-1.5"><PackageCheck size={15} strokeWidth={1.75} className="text-gold" /> Handed to your recipient</li>
        </ul>
      </div>
      <div className="flex items-center px-5 pb-5 md:p-5">
        <Link
          href={ROUTES.COURIER}
          className="inline-flex items-center gap-1.5 rounded-xl border border-gold/50 px-4 py-2 text-sm font-semibold text-gold transition-colors hover:bg-gold/10"
        >
          Send a parcel <ArrowRight size={15} />
        </Link>
      </div>
    </motion.article>
  );
}

/* ─── Section ───────────────────────────────────────────────────── */

export function FleetShowcase() {
  const { data } = useQuery({
    queryKey: ['vehicle-types', 'public'],
    queryFn: listVehicleTypes,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  const fleet = data?.length ? data : FALLBACK_FLEET;
  // Three across only when the row fills; otherwise two across (4 → 2×2), so
  // no card is left stranded on its own row.
  const desktopCols = fleet.length % 3 === 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';

  return (
    <section id="fleet" className="bg-surface-dark px-6 py-20">
      <div className="mx-auto max-w-5xl">
        <motion.div
          className="mb-10 text-center"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-gold">Our Fleet</span>
          <h2 className="mt-2 text-3xl font-black text-white md:text-4xl">The Right Vehicle For Every Trip</h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-gray-400">
            Every vehicle comes with a professional driver. Tell us your group size and we make sure the seats add up.
          </p>
        </motion.div>

        <div className={`grid grid-cols-1 gap-5 sm:grid-cols-2 ${desktopCols}`}>
          {fleet.map((vehicle, i) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} index={i} />
          ))}
        </div>

        <CourierCard />
      </div>
    </section>
  );
}
