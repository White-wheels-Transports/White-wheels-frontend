'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Car,
  ChevronRight,
  Clock3,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { listBookings } from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import { ROUTES } from '@/lib/constants';
import { formatCurrency } from '@/lib/utils';
import { fleetLabel } from '@/lib/fleet';
import type { Booking } from '@/types/booking';

const FILTERS = ['All', 'Active', 'Completed', 'Cancelled'] as const;
type BookingFilter = (typeof FILTERS)[number];

const STATUS_STYLES: Record<Booking['status'], string> = {
  draft: 'bg-gray-400/10 text-gray-300',
  pending_payment: 'bg-yellow-400/10 text-yellow-300',
  partially_paid: 'bg-orange-400/10 text-orange-300',
  confirmed: 'bg-blue-400/10 text-blue-300',
  in_progress: 'bg-gold/10 text-gold',
  completed: 'bg-green-400/10 text-green-300',
  cancelled: 'bg-red-400/10 text-red-300',
  expired: 'bg-gray-400/10 text-gray-400',
};

function formatBookingDate(value: string | null) {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date to be confirmed';
  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

export default function BookingsPage() {
  const [filter, setFilter] = useState<BookingFilter>('All');
  const bookings = useQuery({
    queryKey: ['bookings', 'list', filter],
    queryFn: () => listBookings({
      page: 1,
      limit: 20,
      ...(filter === 'Active' ? { scope: 'active' as const } : {}),
      ...(filter === 'Completed' ? { status: 'completed' as const } : {}),
      ...(filter === 'Cancelled' ? { status: 'cancelled' as const } : {}),
    }),
  });

  const items = bookings.data?.data.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Travel activity</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white">My bookings</h1>
          <p className="mt-2 text-sm text-gray-400">Your trips and requests, all in one place.</p>
        </div>
        <Link
          href={ROUTES.NEW_BOOKING}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-black transition-colors hover:bg-yellow-400"
        >
          <Plus size={17} /> New booking
        </Link>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
          <div>
            <h2 className="font-bold text-white">Booking history</h2>
            <p className="mt-1 text-xs text-gray-500">Filter your recent and upcoming activity.</p>
          </div>
          <span className="rounded-full border border-border bg-surface-raised px-3 py-1 text-xs font-medium text-gray-400">
            {bookings.isPending ? 'Loading…' : `${bookings.data?.data.total ?? 0} shown`}
          </span>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 sm:px-6" role="tablist" aria-label="Filter bookings">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={filter === item}
              onClick={() => setFilter(item)}
              className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
                filter === item
                  ? 'border-gold text-gold'
                  : 'border-transparent text-gray-500 hover:text-white'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {bookings.isPending ? (
          <div className="space-y-3 p-5 sm:p-6" aria-label="Loading bookings">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-xl bg-surface-raised" />
            ))}
          </div>
        ) : bookings.isError ? (
          <div className="px-6 py-14 text-center">
            <p className="font-semibold text-white">We couldn&apos;t load your bookings</p>
            <p className="mt-2 text-sm text-gray-400">{extractApiError(bookings.error)}</p>
            <button
              type="button"
              onClick={() => void bookings.refetch()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-white hover:border-gold/50"
            >
              <RefreshCw size={15} /> Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center sm:py-16">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/10 text-gold">
              <CalendarDays size={25} />
            </div>
            <h3 className="mt-4 font-bold text-white">
              {filter === 'All' ? 'Your journeys start here' : `No ${filter.toLowerCase()} bookings`}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-400">
              {filter === 'All'
                ? 'You haven’t made a booking yet. Plan a trip and we’ll keep the details right here.'
                : 'There are no bookings in this category right now.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((booking) => (
              <li key={booking.id} className="px-5 py-5 transition-colors hover:bg-surface-raised/40 sm:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-gray-300">
                      {booking.type === 'courier' ? <Package size={19} /> : <Car size={19} />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {booking.pickupLocation || 'Pickup to be confirmed'}
                        <span className="mx-2 text-gray-600">→</span>
                        {booking.dropoffLocation || 'Destination to be confirmed'}
                      </p>
                      <p className="mt-1 truncate text-xs text-gray-500">
                        {booking.reference} <span className="mx-1.5">·</span>
                        {booking.type === 'courier' ? 'Courier request' : fleetLabel(booking.vehicles, booking.vehicleType?.name || 'Group ride')}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 size={13} className="text-gold" /> {formatBookingDate(booking.pickupDate)}
                        </span>
                        {booking.groupSize && (
                          <span className="inline-flex items-center gap-1.5">
                            <Users size={13} className="text-gold" /> {booking.groupSize} passengers
                          </span>
                        )}
                        {booking.pickupLocation && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin size={13} className="text-gold" /> Route details
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4 pl-[56px] sm:justify-end sm:pl-0">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      {booking.issues?.some((issue) => issue.severity === 'blocking') && (
                        <span className="rounded-full border border-orange-400/40 bg-orange-400/10 px-2.5 py-1 text-xs font-semibold text-orange-300">
                          Needs attention
                        </span>
                      )}
                      {booking.createdByStaff && (
                        <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-xs font-semibold text-gold">
                          Booked for you
                        </span>
                      )}
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS_STYLES[booking.status]}`}>
                        {booking.status.replaceAll('_', ' ')}
                      </span>
                      {booking.totalAmount > 0 && (
                        <span className="text-sm font-semibold text-gray-300">
                          {formatCurrency(booking.totalAmount / 100)}
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/bookings/${booking.id}`}
                      aria-label={`View booking ${booking.reference}`}
                      className="rounded-lg p-1 text-gray-500 transition-colors hover:bg-gold/10 hover:text-gold"
                    >
                      <ChevronRight size={17} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
