'use client';

import type { MetricsSummary } from '@/lib/api/operations';
import { bookingStatusLabel, titleCase } from '@/lib/status';
import { Skeleton } from '@/components/ui/Skeleton';

type RouteRow = MetricsSummary['breakdowns']['topRoutes'][number];

const STATUS_COLORS: Record<string, string> = {
  draft: '#94a3b8',
  pending_payment: '#fbbf24',
  partially_paid: '#fb923c',
  confirmed: '#60a5fa',
  in_progress: '#a78bfa',
  completed: '#34d399',
  cancelled: '#f87171',
  expired: '#64748b',
};

const statusName = bookingStatusLabel;

export function BookingStatusChart({
  byStatus,
  loading,
  error,
}: {
  byStatus: Record<string, number>;
  loading: boolean;
  error: boolean;
}) {
  const entries = Object.entries(byStatus).filter(([, count]) => Number.isFinite(count) && count > 0);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div>
        <h2 className="font-bold text-white">Booking status</h2>
        <p className="mt-1 text-xs text-gray-500">How requests are progressing</p>
      </div>
      {loading ? (
        <div role="status" aria-label="Loading booking status" className="mt-5 grid items-center gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div className="mx-auto h-36 w-36 animate-pulse rounded-full border-[16px] border-surface-raised" />
          <ul className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Skeleton variant="circular" className="h-2 w-2 shrink-0" />
                <Skeleton variant="text" className="h-3 flex-1" />
                <Skeleton variant="text" className="h-3 w-4" />
              </li>
            ))}
          </ul>
        </div>
      ) : total > 0 ? (
        <div className="mt-5 grid items-center gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
          <svg viewBox="0 0 160 160" role="img" aria-label={`${total} bookings by status`} className="mx-auto h-36 w-36">
            <circle cx="80" cy="80" r={radius} fill="none" stroke="rgb(var(--surface-raised))" strokeWidth="16" />
            {entries.map(([status, count]) => {
              const length = (count / total) * circumference;
              const currentOffset = offset;
              offset += length;
              return (
                <circle
                  key={status}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={STATUS_COLORS[status] ?? '#94a3b8'}
                  strokeWidth="16"
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-currentOffset}
                  transform="rotate(-90 80 80)"
                >
                  <title>{`${statusName(status)}: ${count} bookings`}</title>
                </circle>
              );
            })}
            <text x="80" y="77" textAnchor="middle" fill="rgb(var(--fg))" fontSize="24" fontWeight="700">{total}</text>
            <text x="80" y="96" textAnchor="middle" fill="rgb(var(--gray-500))" fontSize="10">bookings</text>
          </svg>
          <ul className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
            {entries.map(([status, count]) => (
              <li key={status} className="flex min-w-0 items-center gap-2 text-xs">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[status] ?? '#94a3b8' }} />
                <span className="min-w-0 flex-1 truncate text-gray-400">{statusName(status)}</span>
                <span className="font-semibold tabular-nums text-white">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-gray-500">
          {error ? 'Booking status could not be loaded.' : 'No bookings to display yet.'}
        </p>
      )}
    </article>
  );
}

export function PopularRoutesChart({
  routes,
  loading,
  error,
}: {
  routes: RouteRow[];
  loading: boolean;
  error: boolean;
}) {
  const items = routes.slice(0, 6);
  const maxBookings = Math.max(1, ...items.map((route) => route.bookings));
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div>
        <h2 className="font-bold text-white">Most requested routes</h2>
        <p className="mt-1 text-xs text-gray-500">Bookings that reached checkout · last 30 days</p>
      </div>
      {loading ? (
        <ol role="status" aria-label="Loading routes" className="mt-5 space-y-4">
          {['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5'].map((width, item) => (
            <li key={item}>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <Skeleton variant="text" className={`h-3.5 ${width}`} />
                <Skeleton variant="text" className="h-3 w-5" />
              </div>
              <div className="h-2 rounded-full bg-surface-raised" />
            </li>
          ))}
        </ol>
      ) : items.length ? (
        <ol className="mt-5 space-y-4">
          {items.map((route, index) => {
            const label = route.origin || route.destination
              ? `${titleCase(route.origin || 'Not set')} → ${titleCase(route.destination || 'Not set')}`
              : 'Parcels (no state set)';
            return (
              <li key={`${route.origin}-${route.destination}-${index}`}>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm text-gray-200" title={label}>{label}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-white">{route.bookings}</span>
                </div>
                <div role="img" aria-label={`${route.bookings} bookings`} className="h-2 overflow-hidden rounded-full bg-surface-raised">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-gold/60 to-gold"
                    style={{ width: `${Math.max(3, (route.bookings / maxBookings) * 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-gray-500">
          {error ? 'Route data could not be loaded.' : 'No checkout routes to display yet.'}
        </p>
      )}
    </article>
  );
}
