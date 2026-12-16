'use client';

import { ListSkeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock3,
  MapPin,
  Package,
  RefreshCw,
} from 'lucide-react';
import { listBookings } from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import { ROUTES } from '@/lib/constants';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import type { Booking } from '@/types/booking';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';
import { PaymentHistory } from '@/components/booking/PaymentHistory';

function bookingDate(value: string | null) {
  if (!value) return 'Date to be confirmed';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date to be confirmed';

  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

/** The soonest trip still ahead, preferring ones already paid for; unpaid drafts only when nothing else is planned. */
function pickNextTrip(items: Booking[]): Booking | undefined {
  const now = Date.now();
  const time = (b: Booking) => (b.pickupDate ? new Date(b.pickupDate).getTime() : Number.POSITIVE_INFINITY);
  const ahead = items
    .filter((b) => b.status !== 'draft' && (b.pickupDate === null || time(b) >= now - 86_400_000))
    .sort((a, b) => time(a) - time(b));
  const paid = ahead.filter((b) => ['confirmed', 'part_paid', 'in_progress'].includes(b.status));
  return paid[0] ?? ahead[0] ?? items[0];
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const firstName = user?.fullName.trim().split(/\s+/)[0] || 'there';

  const recent = useQuery({
    queryKey: ['bookings', 'dashboard', 'recent'],
    queryFn: () => listBookings({ page: 1, limit: 5 }),
  });
  const active = useQuery({
    queryKey: ['bookings', 'dashboard', 'active-count'],
    queryFn: () => listBookings({ page: 1, limit: 20, scope: 'active' }),
  });
  const completed = useQuery({
    queryKey: ['bookings', 'dashboard', 'completed-count'],
    queryFn: () => listBookings({ page: 1, limit: 1, status: 'completed' }),
  });

  const nextBooking = pickNextTrip(active.data?.data.items ?? []);
  const stats = [
    {
      label: 'Total bookings',
      value: recent.isPending ? null : recent.isError ? 'Unavailable' : String(recent.data.data.total),
      detail: 'All your trips and requests',
      icon: CalendarDays,
      iconStyle: 'bg-gold/10 text-gold',
    },
    {
      label: 'Active trips',
      value: active.isPending ? null : active.isError ? 'Unavailable' : String(active.data.data.total),
      detail: 'Bookings in progress or ahead',
      icon: Car,
      iconStyle: 'bg-blue-400/10 text-blue-300',
    },
    {
      label: 'Completed',
      value: completed.isPending ? null : completed.isError ? 'Unavailable' : String(completed.data.data.total),
      detail: 'Trips completed',
      icon: CheckCircle2,
      iconStyle: 'bg-green-400/10 text-green-300',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="relative isolate overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="pointer-events-none absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)] lg:items-center lg:p-10">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Your travel hub</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-gray-400 sm:text-base">
              Arrange your next trip, keep track of your bookings, and get where you need to go with confidence.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={ROUTES.NEW_BOOKING}
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-black transition-colors hover:bg-yellow-400"
              >
                <Car size={17} /> Book a ride <ArrowRight size={16} />
              </Link>
              <Link
                href={ROUTES.COURIER}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-raised px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-gold/50"
              >
                <Package size={17} /> Send a parcel
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-gold/20 bg-black/20 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/10 text-gold">
                <MapPin size={21} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Your next trip</p>
                {active.isPending ? (
                  <div className="mt-1.5 h-4 w-40 animate-pulse rounded bg-surface-raised" />
                ) : (
                  <p className="mt-0.5 font-semibold text-white">
                    {active.isError ? 'Trip details unavailable' : nextBooking ? 'Booking in your plans' : 'The road is open'}
                  </p>
                )}
              </div>
            </div>

            {active.isPending ? (
              <div aria-hidden="true" className="mt-5 space-y-3">
                <div className="h-3.5 w-full animate-pulse rounded bg-surface-raised" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-surface-raised" />
                <div className="flex items-center justify-between pt-1">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-surface-raised" />
                  <div className="h-6 w-20 animate-pulse rounded-full bg-surface-raised" />
                </div>
              </div>
            ) : nextBooking ? (
              <div className="mt-5 space-y-3">
                <p className="break-words text-sm leading-6 text-gray-300">
                  {nextBooking.pickupLocation || 'Pickup to be confirmed'}
                  <span className="mx-2 text-gold">→</span>
                  {nextBooking.dropoffLocation || 'Destination to be confirmed'}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-sm text-gray-400">
                    <Clock3 size={15} /> {bookingDate(nextBooking.pickupDate)}
                  </span>
                  <BookingStatusPill status={nextBooking.status} courier={nextBooking.type === 'courier'} />
                </div>
              </div>
            ) : active.isError ? (
              <p className="mt-4 text-sm text-gray-400">{extractApiError(active.error)}</p>
            ) : (
              <p className="mt-4 text-sm leading-6 text-gray-400">
                Your upcoming bookings will appear here. Start planning your next journey when you&apos;re ready.
              </p>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Booking summary" className="grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, detail, icon: Icon, iconStyle }) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-gray-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-gray-400">{label}</p>
                {value === null ? (
                  <div className="mt-2 flex h-9 items-center"><div className="h-7 w-12 animate-pulse rounded-md bg-surface-raised" /></div>
                ) : (
                  <p className={`mt-2 font-black text-white ${value === 'Unavailable' ? 'text-sm' : 'text-3xl'}`}>{value}</p>
                )}
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconStyle}`}>
                <Icon size={19} />
              </div>
            </div>
            <p className="mt-3 text-xs text-gray-500">{detail}</p>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-white">Recent bookings</h2>
            <p className="mt-1 text-sm text-gray-500">Your latest trip activity</p>
          </div>
          <Link href={ROUTES.BOOKINGS} className="inline-flex items-center gap-1 text-sm font-semibold text-gold hover:underline">
            View all <ChevronRight size={16} />
          </Link>
        </div>

        {recent.isPending ? (
          <ListSkeleton rows={3} label="Loading bookings" />
        ) : recent.isError ? (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-white">We couldn&apos;t load your bookings</p>
            <p className="mt-2 text-sm text-gray-400">{extractApiError(recent.error)}</p>
            <button
              type="button"
              onClick={() => void recent.refetch()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-white hover:border-gold/50"
            >
              <RefreshCw size={15} /> Try again
            </button>
          </div>
        ) : recent.data.data.items.length === 0 ? (
          <div className="px-6 py-12 text-center sm:py-16">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/10 text-gold">
              <CalendarDays size={25} />
            </div>
            <h3 className="mt-4 font-bold text-white">Your journeys start here</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-400">
              You haven&apos;t made a booking yet. Once you do, we&apos;ll keep the details right here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {recent.data.data.items.map((booking) => (
              <Link
                key={booking.id}
                href={`/bookings/${booking.id}`}
                className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-raised/60 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-gray-300">
                    {booking.type === 'courier' ? <Package size={18} /> : <Car size={18} />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {booking.pickupLocation || 'Pickup to be confirmed'}
                      <span className="mx-2 text-gray-500">→</span>
                      {booking.dropoffLocation || 'Destination to be confirmed'}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {booking.reference} <span className="mx-1.5">·</span> {bookingDate(booking.pickupDate)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 pl-[52px] sm:pl-0">
                  <div className="flex items-center gap-3">
                    <BookingStatusPill status={booking.status} courier={booking.type === 'courier'} />
                    {booking.totalAmount > 0 && (
                      <span className="text-sm font-semibold text-gray-300">
                        {formatCurrency(booking.totalAmount / 100)}
                      </span>
                    )}
                  </div>
                  <ChevronRight size={17} className="text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-gold" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <PaymentHistory />
    </div>
  );
}
