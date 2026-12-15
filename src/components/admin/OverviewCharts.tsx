'use client';

import { useId } from 'react';
import type { MetricsSummary } from '@/lib/api/operations';
import { formatCurrency } from '@/lib/utils';
import { bookingStatusLabel, titleCase } from '@/lib/status';
import { Skeleton } from '@/components/ui/Skeleton';

type TrendRow = MetricsSummary['trends'][number];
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

function shortPeriod(value: string) {
  const date = new Date(`${value}T12:00:00+01:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }).format(date);
}

const statusName = bookingStatusLabel;


/** A day key (YYYY-MM-DD) in Lagos time. */
function lagosDay(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(date);
}

/**
 * The API only returns days that had activity. Fill the gaps with zero so
 * the chart always shows a continuous 30-day line, not a lone dot.
 */
function fillDays(rows: TrendRow[], days = 30): TrendRow[] {
  if (!rows.length || !/^\d{4}-\d{2}-\d{2}$/.test(rows[0].period)) return rows;
  const byDay = new Map(rows.map((row) => [row.period, row]));
  const out: TrendRow[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = lagosDay(new Date(Date.now() - i * 86_400_000));
    out.push(byDay.get(key) ?? {
      period: key, collectedKobo: 0, refundedKobo: 0, netRevenueKobo: 0,
      bookingsCreated: 0, bookingsBooked: 0, bookingsCancelled: 0,
    });
  }
  return out;
}

export function RevenueTrendChart({
  rows: rawRows,
  loading,
  error,
}: {
  rows: TrendRow[];
  loading: boolean;
  error: boolean;
}) {
  const id = useId();
  const rows = fillDays(rawRows);
  const width = 720;
  const height = 250;
  const left = 72;
  const right = 18;
  const top = 14;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...rows.flatMap((row) => [row.collectedKobo, row.refundedKobo]));
  const x = (index: number) => left + (rows.length === 1 ? plotWidth / 2 : (index / Math.max(1, rows.length - 1)) * plotWidth);
  const y = (value: number) => top + plotHeight - (value / maxValue) * plotHeight;
  const collectedPoints = rows.map((row, index) => `${x(index)},${y(row.collectedKobo)}`);
  const refundedPoints = rows.map((row, index) => `${x(index)},${y(row.refundedKobo)}`);
  const areaPath = rows.length
    ? `M ${x(0)} ${top + plotHeight} L ${collectedPoints.join(' L ')} L ${x(rows.length - 1)} ${top + plotHeight} Z`
    : '';
  const linePath = (points: string[]) => points.length ? `M ${points.join(' L ')}` : '';
  const tickValues = [0, 0.25, 0.5, 0.75, 1].map((fraction) => maxValue * fraction);
  const labelIndexes = rows.length > 2 ? [0, Math.floor((rows.length - 1) / 2), rows.length - 1] : rows.map((_, index) => index);

  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-white">Revenue trend</h2>
          <p className="mt-1 text-xs text-gray-500">Payments collected and refunds processed · last 30 days · NGN</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-gray-400">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold" />Collected</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" />Refunded</span>
        </div>
      </div>
      {loading ? (
        <div role="status" aria-label="Loading revenue" className="mt-4 pb-2">
          <div className="relative h-56">
            {[0, 1, 2, 3, 4].map((line) => (
              <div key={line} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${line * 25}%` }}>
                <Skeleton variant="text" className="h-2.5 w-8 shrink-0" />
                <div className="h-px flex-1 bg-border/60" />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between pl-10">
            {[0, 1, 2].map((tick) => <Skeleton key={tick} variant="text" className="h-2.5 w-12" />)}
          </div>
        </div>
      ) : rows.length ? (
        <div className="mt-4 pb-2">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-labelledby={`${id}-title ${id}-description`}
            className="h-56 w-full overflow-visible"
            preserveAspectRatio="none"
          >
            <title id={`${id}-title`}>Revenue collected and refunds processed</title>
            <desc id={`${id}-description`}>A daily line chart in Nigerian naira for the last 30 days.</desc>
            <defs>
              <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#ffaa00" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#ffaa00" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {tickValues.map((value, index) => {
              const yPosition = y(value);
              return (
                <g key={index}>
                  <line x1={left} x2={width - right} y1={yPosition} y2={yPosition} stroke="#29303a" strokeDasharray={index === 0 ? undefined : '3 5'} />
                  <text x={left - 10} y={yPosition + 4} textAnchor="end" fill="#77808e" fontSize="10">
                    {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', notation: 'compact', maximumFractionDigits: 1 }).format(value / 100)}
                  </text>
                </g>
              );
            })}
            <path d={areaPath} fill={`url(#${id}-area)`} />
            <path d={linePath(collectedPoints)} fill="none" stroke="#ffaa00" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={linePath(refundedPoints)} fill="none" stroke="#fb7185" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {rows.map((row, index) => (row.collectedKobo === 0 && row.refundedKobo === 0 ? null : (
              <g key={row.period}>
                <circle cx={x(index)} cy={y(row.collectedKobo)} r="3.5" fill="#ffaa00" stroke="#111318" strokeWidth="2">
                  <title>{`${row.period} · Collected ${formatCurrency(row.collectedKobo / 100)}`}</title>
                </circle>
                {row.refundedKobo > 0 && <circle cx={x(index)} cy={y(row.refundedKobo)} r="2.5" fill="#fb7185" stroke="#111318" strokeWidth="1.5">
                  <title>{`${row.period} · Refunded ${formatCurrency(row.refundedKobo / 100)}`}</title>
                </circle>}
              </g>
            )))}
            {labelIndexes.map((index) => (
              <text key={index} x={x(index)} y={height - 7} textAnchor={index === 0 ? 'start' : index === rows.length - 1 ? 'end' : 'middle'} fill="#77808e" fontSize="10">
                {shortPeriod(rows[index].period)}
              </text>
            ))}
          </svg>
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-gray-500">
          {error ? 'Revenue trend could not be loaded.' : 'No payment activity in this period yet.'}
        </p>
      )}
    </article>
  );
}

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
            <circle cx="80" cy="80" r={radius} fill="none" stroke="#29303a" strokeWidth="16" />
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
            <text x="80" y="77" textAnchor="middle" fill="#f8fafc" fontSize="24" fontWeight="700">{total}</text>
            <text x="80" y="96" textAnchor="middle" fill="#77808e" fontSize="10">bookings</text>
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
