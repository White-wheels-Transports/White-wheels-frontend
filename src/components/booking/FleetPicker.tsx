'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, Bus, BusFront, Car, Check, Minus, Plus, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cloudinaryResized, type VehicleTypeSummary } from '@/lib/api/vehicle-types';
import {
  fleetLines,
  fleetTotals,
  overLimit,
  suggestFleet,
  type FleetSelection,
} from '@/lib/fleet';

const MAX_PER_TYPE = 1000;

interface FleetPickerProps {
  types: VehicleTypeSummary[];
  value: FleetSelection;
  onChange: (next: FleetSelection) => void;
  /** Passengers to seat; drives the seat check and the suggestion. */
  groupSize: number;
  /** Smaller rows without photos, for back-office forms. */
  compact?: boolean;
  /** Optional per-type extra line, e.g. "From ₦150,000/day". */
  renderExtra?: (type: VehicleTypeSummary) => ReactNode;
}

/**
 * Lets the customer build any mix of vehicles: e.g. 4 cars + 10 Hiace
 * 14-seaters + 10 Hiace 18-seaters + 5 Coasters. Each type has its own
 * quantity stepper; the footer checks seats against the passenger count.
 */
export function FleetPicker({ types, value, onChange, groupSize, compact = false, renderExtra }: FleetPickerProps) {
  const lines = fleetLines(value, types);
  const totals = fleetTotals(lines);
  const tooMany = overLimit(lines);
  const seatsShort = Math.max(0, groupSize - totals.seats);

  const set = (slug: string, quantity: number) => {
    const clamped = Math.max(0, Math.min(MAX_PER_TYPE, Math.floor(quantity) || 0));
    const next = { ...value };
    if (clamped === 0) delete next[slug];
    else next[slug] = clamped;
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {groupSize > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500">Mix and match any vehicles. Set a quantity for each type you want.</p>
          <button
            type="button"
            onClick={() => onChange(suggestFleet(groupSize, types))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/30 bg-gold/5 px-3 py-1.5 text-xs font-semibold text-gold transition-colors hover:bg-gold/10"
          >
            <BusFront size={14} aria-hidden="true" /> Suggest a fleet for {groupSize}
          </button>
        </div>
      )}

      <ul className="space-y-2.5">
        {types.map((type) => {
          const quantity = value[type.slug] ?? 0;
          const selected = quantity > 0;
          const limited = type.maxQuantity !== null;
          const over = limited && quantity > (type.maxQuantity ?? 0);
          const photo = type.images?.exterior?.[0];
          const Icon = type.seatCapacity <= 6 ? Car : Bus;
          return (
            <li
              key={type.id}
              className={cn(
                'flex items-center gap-3 rounded-2xl border-2 transition-colors sm:gap-4',
                compact ? 'p-3' : 'p-3.5 sm:p-4',
                over ? 'border-red-400/60 bg-red-400/5' : selected ? 'border-gold bg-gold/10' : 'border-border bg-surface',
              )}
            >
              {!compact && (
                photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cloudinaryResized(photo.secure_url, 192, 128)} alt={photo.alt_text || type.name} width={96} height={64} loading="lazy" decoding="async" className="hidden h-16 w-24 shrink-0 rounded-xl object-cover sm:block" />
                ) : (
                  <div className="hidden h-16 w-24 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold sm:flex"><Icon size={24} /></div>
                )
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className={cn('font-semibold text-white', compact ? 'text-sm' : 'text-base')}>{type.name}</h3>
                  {selected && !over && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gold"><Check size={10} className="text-black" /></span>}
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-400">
                  <span className="inline-flex items-center gap-1"><Users size={12} className="text-gold" />{type.seatCapacity} seats each</span>
                  {limited && <span className={over ? 'text-red-300' : ''}>Max {type.maxQuantity} per day</span>}
                  {selected && <span className="text-gray-300">= {quantity * type.seatCapacity} seats</span>}
                </p>
                {!compact && renderExtra?.(type)}
              </div>
              <div className="flex shrink-0 items-center rounded-xl border border-border bg-surface-raised">
                <button
                  type="button"
                  aria-label={`One fewer ${type.name}`}
                  onClick={() => set(type.slug, quantity - 1)}
                  disabled={quantity === 0}
                  className="flex h-10 w-9 items-center justify-center text-gray-300 transition-colors hover:text-gold disabled:opacity-30"
                >
                  <Minus size={15} />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label={`Number of ${type.name}`}
                  value={quantity}
                  onChange={(event) => set(type.slug, Number(event.target.value.replace(/\D/g, '')))}
                  onFocus={(event) => event.target.select()}
                  className="h-10 w-12 bg-transparent text-center text-sm font-bold text-white focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`One more ${type.name}`}
                  onClick={() => set(type.slug, quantity + 1)}
                  disabled={limited && quantity >= (type.maxQuantity ?? 0)}
                  className="flex h-10 w-9 items-center justify-center text-gray-300 transition-colors hover:text-gold disabled:opacity-30"
                >
                  <Plus size={15} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div
        aria-live="polite"
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm',
          totals.vehicles === 0
            ? 'border-border bg-surface text-gray-400'
            : seatsShort > 0 || tooMany.length
              ? 'border-orange-400/40 bg-orange-400/5 text-orange-200'
              : 'border-emerald-400/30 bg-emerald-400/5 text-emerald-200',
        )}
      >
        <span className="font-semibold">
          {totals.vehicles === 0
            ? 'No vehicles selected yet'
            : `${totals.vehicles} vehicle${totals.vehicles === 1 ? '' : 's'} · ${totals.seats} seats`}
        </span>
        {totals.vehicles > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs">
            {tooMany.length ? (
              <><AlertTriangle size={13} /> Only {tooMany.map((l) => `${l.type.maxQuantity} ${l.type.name}`).join(', ')} available per day</>
            ) : seatsShort > 0 ? (
              <><AlertTriangle size={13} /> {seatsShort} more seat{seatsShort === 1 ? '' : 's'} needed for {groupSize} passengers</>
            ) : (
              <><Check size={13} /> Seats all {groupSize} passenger{groupSize === 1 ? '' : 's'}</>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

/** True when the fleet has at least one vehicle, seats everyone and respects fleet limits. */
export function isFleetValid(types: VehicleTypeSummary[], value: FleetSelection, groupSize: number): boolean {
  const lines = fleetLines(value, types);
  const totals = fleetTotals(lines);
  return totals.vehicles > 0 && totals.seats >= groupSize && overLimit(lines).length === 0;
}

/** Loading placeholder with the picker's own rows: photo, name and seats, quantity stepper. */
export function FleetPickerSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul role="status" aria-label="Loading vehicles" className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 rounded-2xl border-2 border-border bg-surface p-3.5 sm:gap-4 sm:p-4">
          <div className="hidden h-16 w-24 shrink-0 animate-pulse rounded-xl bg-surface-raised sm:block" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className={cn('h-4 animate-pulse rounded bg-surface-raised', i % 2 ? 'w-44' : 'w-36')} />
            <div className="h-2.5 w-24 animate-pulse rounded bg-surface-raised/70" />
            <div className="h-2.5 w-40 max-w-full animate-pulse rounded bg-surface-raised/70" />
          </div>
          <div className="h-10 w-[114px] shrink-0 animate-pulse rounded-xl border border-border bg-surface-raised" />
        </li>
      ))}
    </ul>
  );
}
