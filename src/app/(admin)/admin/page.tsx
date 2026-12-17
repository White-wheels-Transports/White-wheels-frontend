'use client';

import { RowsSkeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CarFront,
  ClipboardList,
  CircleDollarSign,
  RefreshCw,
} from 'lucide-react';
import { BookingStatusChart, PopularRoutesChart } from '@/components/admin/OverviewCharts';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/Skeleton';

// recharts is ~140 kB gzipped: load it in its own chunk so the KPIs and
// operations lists render first instead of waiting for the chart library.
const RevenueTrendChart = dynamic(
  () => import('@/components/admin/RevenueChart').then((mod) => mod.RevenueTrendChart),
  {
    ssr: false,
    loading: () => (
      <article className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </article>
    ),
  },
);
import { extractApiError } from '@/lib/api/client';
import { getMetricsSummary, getOperationsSnapshot } from '@/lib/api/operations';
import { formatCurrency, formatNairaShort } from '@/lib/utils';
import { fleetLabel } from '@/lib/fleet';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';

function formatDate(value: string | null) {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date to be confirmed';
  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

function MetricCard({
  label,
  value,
  exact,
  detail,
  icon: Icon,
}: {
  label: string;
  /** null while loading. */
  value: string | null;
  /** The precise figure, shown on hover when `value` is shortened. */
  exact?: string;
  detail: string;
  icon: typeof Banknote;
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-gray-400">{label}</p>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold">
          <Icon size={18} />
        </span>
      </div>
      {value === null ? (
        <div className="mt-3 flex h-7 items-center sm:h-8"><div className="h-6 w-28 animate-pulse rounded-md bg-surface-raised" /></div>
      ) : (
        <p title={exact} className="mt-3 truncate text-xl font-black tabular-nums text-white sm:text-2xl">{value}</p>
      )}
      <p className="mt-1 min-h-8 text-xs leading-4 text-gray-500">{detail}</p>
    </article>
  );
}

export default function AdminOverviewPage() {
  const metrics = useQuery({ queryKey: ['admin-metrics', 'summary'], queryFn: () => getMetricsSummary() });
  const operations = useQuery({ queryKey: ['admin-metrics', 'operations'], queryFn: getOperationsSnapshot });
  const summary = metrics.data;
  const snapshot = operations.data;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="relative isolate overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="pointer-events-none absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8 lg:p-10">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Operations workspace</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">Operations overview</h1>
            <p className="mt-3 text-sm text-gray-400">
              Live performance, upcoming trips and balances requiring attention.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/bookings" className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-3 text-sm font-bold text-black hover:bg-yellow-400">
              <ClipboardList size={16} /> Requests <ArrowUpRight size={15} />
            </Link>
            <Link href="/admin/fleet" className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-white hover:border-gold/40">
              <CarFront size={16} /> Fleet
            </Link>
          </div>
        </div>
      </section>

      {metrics.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm">
          <span className="text-red-200">Metrics unavailable: {extractApiError(metrics.error)}</span>
          <button type="button" onClick={() => void metrics.refetch()} className="inline-flex items-center gap-2 text-white hover:text-gold">
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}
      {operations.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm">
          <span className="text-red-200">Operational queue unavailable: {extractApiError(operations.error)}</span>
          <button type="button" onClick={() => void operations.refetch()} className="inline-flex items-center gap-2 text-white hover:text-gold">
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      <section aria-label="Business metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Net revenue · 30 days"
          value={summary ? formatNairaShort(summary.revenue.netRevenueKobo / 100) : metrics.isPending ? null : 'Unavailable'}
          exact={summary ? formatCurrency(summary.revenue.netRevenueKobo / 100) : undefined}
          detail={summary ? `${formatNairaShort(summary.revenue.collectedKobo / 100)} collected · ${formatNairaShort(summary.revenue.refundedKobo / 100)} refunded` : 'Verified payments less processed refunds'}
          icon={Banknote}
        />
        <MetricCard
          label="Requests created"
          value={summary ? summary.bookings.created.toLocaleString('en-NG') : metrics.isPending ? null : 'Unavailable'}
          detail={summary ? `${summary.bookings.conversionRatePercent}% conversion · ${summary.bookings.cancellationRatePercent}% cancelled` : 'Rolling 30-day window'}
          icon={ClipboardList}
        />
        <MetricCard
          label="Outstanding balances"
          value={summary ? formatNairaShort(summary.revenue.outstandingBalanceKobo / 100) : metrics.isPending ? null : 'Unavailable'}
          exact={summary ? formatCurrency(summary.revenue.outstandingBalanceKobo / 100) : undefined}
          detail={summary ? `${summary.revenue.partPaidBookings.toLocaleString('en-NG')} part-paid booking${summary.revenue.partPaidBookings === 1 ? '' : 's'}` : 'Current balance due'}
          icon={CircleDollarSign}
        />
        <MetricCard
          label="Upcoming trips"
          value={snapshot ? snapshot.upcomingNext7Days.count.toLocaleString('en-NG') : operations.isPending ? null : 'Unavailable'}
          detail="Confirmed or part-paid in the next 7 days"
          icon={CalendarClock}
        />
      </section>

      <RevenueTrendChart />

      <section className="grid min-w-0 gap-5 xl:grid-cols-2">
        <BookingStatusChart
          byStatus={summary?.bookings.byStatus ?? {}}
          loading={metrics.isPending}
          error={metrics.isError}
        />
        <PopularRoutesChart
          routes={summary?.breakdowns.topRoutes ?? []}
          loading={metrics.isPending}
          error={metrics.isError}
        />
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-2">
        <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-white">Balances due soon</h2>
              <p className="mt-1 text-xs text-gray-500">Part payments due within 72 hours</p>
            </div>
            <Link href="/admin/bookings" aria-label="View all bookings" className="text-gray-500 hover:text-gold">
              <ArrowUpRight size={17} />
            </Link>
          </div>
          {operations.isPending ? (
            <RowsSkeleton rows={4} className="mt-3" />
          ) : snapshot?.balancesDueSoon.length ? (
            <ul className="mt-3 divide-y divide-border">
              {snapshot.balancesDueSoon.slice(0, 5).map((booking) => (
                <li key={booking.id} className="py-3">
                  <Link href={`/admin/bookings/${booking.id}`} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white">{booking.reference} · {booking.customer}</span>
                      <span className="mt-1 block text-xs text-gray-500">Due {formatDate(booking.balanceDueAt)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-gold">{formatCurrency(booking.balanceDue / 100)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-gray-500">
              {operations.isError ? 'Balance data could not be loaded.' : 'No balances due within 72 hours.'}
            </p>
          )}
        </article>

        <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-white">Next 7 days</h2>
              <p className="mt-1 text-xs text-gray-500">Upcoming reservations and operating requirements</p>
            </div>
            <CalendarClock size={18} className="text-gold" />
          </div>
          {operations.isPending ? (
            <RowsSkeleton rows={4} trailing="pill" className="mt-3" />
          ) : snapshot?.upcomingNext7Days.items.length ? (
            <ul className="mt-3 divide-y divide-border">
              {snapshot.upcomingNext7Days.items.slice(0, 6).map((booking) => (
                <li key={booking.id} className="py-3">
                  <Link href={`/admin/bookings/${booking.id}`} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white">{booking.reference} · {booking.route}</span>
                      <span className="mt-1 block truncate text-xs text-gray-500">{booking.customer} · {booking.type === 'courier' ? 'Courier' : fleetLabel(booking.vehicles, booking.vehicleType ?? 'Vehicle pending')} · {formatDate(booking.pickupDate)}</span>
                    </span>
                    <BookingStatusPill status={booking.status} courier={booking.type === 'courier'} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-gray-500">
              {operations.isError ? 'Upcoming trips could not be loaded.' : 'No confirmed trips in the next week.'}
            </p>
          )}
        </article>
      </section>
    </div>
  );
}
