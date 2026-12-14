'use client';

import { useQuery } from '@tanstack/react-query';
import { Car, Phone, UserRound } from 'lucide-react';
import { fleetKeys, getBookingDriver } from '@/lib/api/fleet';

const PAID: readonly string[] = ['partially_paid', 'confirmed', 'in_progress'];

/** Driver and vehicle for a paid trip, or "not yet assigned". */
export function DriverCard({ bookingId, status }: { bookingId: string; status: string }) {
  const show = PAID.includes(status);
  const driver = useQuery({
    queryKey: fleetKeys.customer(bookingId),
    queryFn: () => getBookingDriver(bookingId),
    enabled: show,
    refetchInterval: 60_000,
  });
  if (!show) return null;

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold text-white">Your driver</h2>
      {driver.isLoading ? (
        <div className="mt-3 h-16 animate-pulse rounded-xl bg-surface-raised" />
      ) : !driver.data?.assigned ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-3">
          <UserRound size={18} className="shrink-0 text-gray-500" />
          <div>
            <p className="text-sm font-medium text-gray-200">Driver not yet assigned</p>
            <p className="text-xs text-gray-500">We&apos;ll message and email you the moment one is.</p>
          </div>
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {driver.data.items.map((a) => (
            <li key={`${a.driver.phone}-${a.vehicle.plate}`} className="rounded-xl border border-border bg-surface-raised p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                  <UserRound size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{a.driver.name}</p>
                  <a href={`tel:${a.driver.phone}`} className="inline-flex items-center gap-1 text-xs font-medium text-gold">
                    <Phone size={12} /> {a.driver.phone}
                  </a>
                </div>
              </div>
              <div className="mt-3 flex items-start gap-3 border-t border-border pt-3">
                <Car size={16} className="mt-0.5 shrink-0 text-gray-500" />
                <div className="min-w-0 text-xs text-gray-400">
                  <p className="text-sm text-gray-200">
                    {a.vehicle.colour} {a.vehicle.model ?? a.vehicle.type}
                  </p>
                  <p>
                    Plate <span className="font-mono font-semibold tracking-wider text-white">{a.vehicle.plate}</span>
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
