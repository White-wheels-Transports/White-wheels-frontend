'use client';

import { useQuery } from '@tanstack/react-query';
import { Car, Phone, UserRound } from 'lucide-react';
import { fleetKeys, getBookingDriver } from '@/lib/api/fleet';
import { Skeleton } from '@/components/ui/Skeleton';

const PAID: readonly string[] = ['partially_paid', 'confirmed', 'in_progress'];

/** Who is driving a paid booking; shared so the page and the card make one request. */
export function useBookingDriver(bookingId: string, status: string) {
  return useQuery({
    queryKey: fleetKeys.customer(bookingId),
    queryFn: () => getBookingDriver(bookingId),
    enabled: PAID.includes(status),
    refetchInterval: 60_000,
  });
}

/** Driver and vehicle for a paid trip or courier order, or "not yet assigned". */
export function DriverCard({ bookingId, status, courier = false }: { bookingId: string; status: string; courier?: boolean }) {
  const driver = useBookingDriver(bookingId, status);
  if (!PAID.includes(status)) return null;

  return (
    <article className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><Car size={18} /></span>
        <div>
          <h2 className="font-bold text-white">Your driver</h2>
          <p className="mt-1 text-xs text-gray-500">{courier ? 'Who collects your parcel, and in which vehicle' : 'Who picks you up, and in which vehicle'}</p>
        </div>
      </div>
      {driver.isLoading ? (
        <div role="status" aria-label="Loading driver" className="mt-5 flex items-center gap-3 rounded-xl border border-border px-4 py-3">
          <Skeleton variant="circular" className="h-[18px] w-[18px] shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton variant="text" className="w-40" />
            <Skeleton variant="text" className="h-3 w-64 max-w-full" />
          </div>
        </div>
      ) : !driver.data?.assigned ? (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-3">
          <UserRound size={18} className="shrink-0 text-gray-500" />
          <div>
            <p className="text-sm font-medium text-gray-200">Driver not yet assigned</p>
            <p className="text-xs text-gray-500">We&apos;ll message and email you the moment one is.</p>
          </div>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {driver.data.items.map((a) => (
            <li key={`${a.driver.phone}-${a.vehicle.plate}`} className="rounded-xl border border-border bg-surface-raised p-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                  <UserRound size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{a.driver.name}</p>
                  <a href={`tel:${a.driver.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-gold hover:underline">
                    <Phone size={12} /> {a.driver.phone}
                  </a>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
                <p className="min-w-0 truncate text-sm text-gray-300">
                  {a.vehicle.colour} {a.vehicle.model ?? a.vehicle.type}
                </p>
                <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-semibold tracking-wide text-white">
                  {a.vehicle.plate}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
