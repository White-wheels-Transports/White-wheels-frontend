'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, ChartNoAxesColumn, RefreshCw, Table2 } from 'lucide-react';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { extractApiError } from '@/lib/api/client';
import { getMetricsTrends, type MetricsSummary } from '@/lib/api/operations';
import { cn, formatCurrency, formatNairaCompact, formatNairaShort } from '@/lib/utils';
import { Skeleton } from '@/components/ui/Skeleton';

type Row = MetricsSummary['trends'][number];
type GroupBy = 'day' | 'week' | 'month';
type Metric = 'revenue' | 'bookings';

const RANGES = [
  { key: '7d', label: '7D', days: 7, groupBy: 'day', phrase: 'in the last 7 days' },
  { key: '30d', label: '30D', days: 30, groupBy: 'day', phrase: 'in the last 30 days' },
  { key: '90d', label: '90D', days: 90, groupBy: 'week', phrase: 'in the last 90 days' },
  { key: '12m', label: '12M', days: 0, groupBy: 'month', phrase: 'in the last 12 months' },
] as const satisfies readonly { key: string; label: string; days: number; groupBy: GroupBy; phrase: string }[];
type RangeKey = (typeof RANGES)[number]['key'];

const METRICS: { key: Metric; label: string }[] = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'bookings', label: 'Bookings' },
];

/** Series per metric. Colours are theme tokens checked for colour-blind separation. */
const SERIES = {
  revenue: [
    { key: 'collectedKobo', label: 'Collected', color: 'rgb(var(--chart-1))' },
    { key: 'refundedKobo', label: 'Refunded', color: 'rgb(var(--chart-2))' },
  ],
  bookings: [
    { key: 'bookingsCreated', label: 'Requests', color: 'rgb(var(--chart-1))' },
    { key: 'bookingsCancelled', label: 'Cancelled', color: 'rgb(var(--chart-2))' },
  ],
} as const;

const CHART_HEIGHT = 260;
const LAGOS = 'Africa/Lagos';

const lagosToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: LAGOS }).format(new Date());

/** The range's start at Lagos midnight: whole days, or the first of the month 11 months back. */
function rangeStart(range: (typeof RANGES)[number]): string {
  const today = lagosToday();
  if (range.groupBy === 'month') {
    const [y, m] = today.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1 - 11, 1));
    return `${start.toISOString().slice(0, 10)}T00:00:00+01:00`;
  }
  const start = new Date(Date.parse(`${today}T00:00:00Z`) - (range.days - 1) * 86_400_000);
  return `${start.toISOString().slice(0, 10)}T00:00:00+01:00`;
}

const periodDate = (period: string) => new Date(`${period}T12:00:00+01:00`);
const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-NG', { ...options, timeZone: LAGOS });
const TICK = { day: fmt({ day: 'numeric', month: 'short' }), week: fmt({ day: 'numeric', month: 'short' }), month: fmt({ month: 'short' }) };
const FULL = { day: fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), week: fmt({ day: 'numeric', month: 'short', year: 'numeric' }), month: fmt({ month: 'long', year: 'numeric' }) };

const tickLabel = (period: string, groupBy: GroupBy) => TICK[groupBy].format(periodDate(period));
const fullLabel = (period: string, groupBy: GroupBy) =>
  groupBy === 'week' ? `Week of ${FULL.week.format(periodDate(period))}` : FULL[groupBy].format(periodDate(period));

const count = (n: number) => n.toLocaleString('en-NG');
const naira = (kobo: number) => formatCurrency(kobo / 100);

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl border border-border bg-surface-raised/50 p-1">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={value === option.key}
          onClick={() => onChange(option.key)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
            value === option.key ? 'bg-gold text-black' : 'text-gray-400 hover:text-white',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function RevenueTrendChart() {
  const [metric, setMetric] = useState<Metric>('revenue');
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const [asTable, setAsTable] = useState(false);
  const reducedMotion = useReducedMotion();
  const range = RANGES.find((r) => r.key === rangeKey)!;
  const from = rangeStart(range);

  const trends = useQuery({
    queryKey: ['admin-metrics', 'trends', range.key, from],
    // The grouping travels with its rows: while the next range loads, the old rows keep their own labels.
    queryFn: async () => ({ rows: await getMetricsTrends({ from, groupBy: range.groupBy }), groupBy: range.groupBy as GroupBy }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const rows = trends.data?.rows ?? [];
  const groupBy = trends.data?.groupBy ?? range.groupBy;
  const series = SERIES[metric];
  const totals = rows.reduce(
    (t, r) => ({
      collected: t.collected + r.collectedKobo,
      refunded: t.refunded + r.refundedKobo,
      created: t.created + r.bookingsCreated,
      booked: t.booked + r.bookingsBooked,
      cancelled: t.cancelled + r.bookingsCancelled,
    }),
    { collected: 0, refunded: 0, created: 0, booked: 0, cancelled: 0 },
  );
  const isEmpty = metric === 'revenue' ? totals.collected + totals.refunded === 0 : totals.created === 0;

  const net = totals.collected - totals.refunded;
  const headline =
    metric === 'revenue'
      ? { label: `Net revenue ${range.phrase}`, value: formatNairaShort(net / 100), exact: naira(net), detail: `${formatNairaShort(totals.collected / 100)} collected · ${formatNairaShort(totals.refunded / 100)} refunded` }
      : { label: `Requests ${range.phrase}`, value: count(totals.created), exact: undefined, detail: `${count(totals.booked)} booked · ${count(totals.cancelled)} cancelled` };

  return (
    <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Chart" value={metric} options={METRICS} onChange={setMetric} />
        <div className="hidden flex-1 sm:block" />
        <Segmented label="Range" value={rangeKey} options={RANGES.map((r) => ({ key: r.key, label: r.label }))} onChange={setRangeKey} />
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          aria-label={asTable ? 'Show as chart' : 'Show as table'}
          title={asTable ? 'Show as chart' : 'Show as table'}
          className="rounded-xl border border-border p-2.5 text-gray-400 hover:text-white"
        >
          {asTable ? <ChartNoAxesColumn size={15} /> : <Table2 size={15} />}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-gray-400">{headline.label}</p>
          {trends.isPending ? (
            <>
              <Skeleton className="mt-2 h-9 w-44 rounded-lg" />
              <Skeleton variant="text" className="mt-2 h-3 w-52" />
            </>
          ) : (
            <>
              <p title={headline.exact} className="mt-1 text-[2rem] font-black leading-tight tracking-tight text-white tabular-nums">{headline.value}</p>
              <p className="mt-1 text-xs text-gray-500 tabular-nums">{headline.detail}</p>
            </>
          )}
        </div>
        <ul className="flex gap-4 text-xs text-gray-400">
          {series.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative -mx-2 mt-4 sm:mx-0" style={{ minHeight: CHART_HEIGHT }}>
        {trends.isPending ? (
          <Skeleton className="mx-2 h-[260px] sm:mx-0" />
        ) : trends.isError && !trends.data ? (
          <div className="flex h-[260px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-center">
            <AlertCircle size={20} className="text-red-300" />
            <p className="text-sm text-gray-400">{extractApiError(trends.error)}</p>
            <button type="button" onClick={() => void trends.refetch()} className="inline-flex items-center gap-2 text-sm font-semibold text-gold">
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        ) : asTable ? (
          <TrendTable rows={rows} metric={metric} groupBy={groupBy} />
        ) : (
          <div className={cn('transition-opacity duration-200', trends.isFetching && 'opacity-60')} aria-busy={trends.isFetching}>
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap={rows.length > 20 ? '18%' : '28%'} accessibilityLayer>
                <defs>
                  <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgb(var(--chart-1))" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="rgb(var(--chart-1))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="rgb(var(--border))" strokeDasharray="4 4" />
                <XAxis
                  dataKey="period"
                  tickFormatter={(p: string) => tickLabel(p, groupBy)}
                  tick={{ fill: 'rgb(var(--gray-500))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  tickMargin={8}
                />
                <YAxis
                  tickFormatter={(v: number) => (metric === 'revenue' ? formatNairaCompact(v / 100) : count(v))}
                  tick={{ fill: 'rgb(var(--gray-500))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={metric === 'revenue' ? 64 : 36}
                />
                <Tooltip
                  cursor={metric === 'revenue' ? { stroke: 'rgb(var(--chart-1))', strokeOpacity: 0.35 } : { fill: 'rgb(var(--surface-raised))' }}
                  content={({ active, payload }) =>
                    active && payload?.length ? <TrendTooltip row={payload[0].payload as Row} metric={metric} groupBy={groupBy} /> : null
                  }
                />
                {metric === 'revenue' ? (
                  <>
                    <Area
                      type="monotone"
                      dataKey="collectedKobo"
                      name="Collected"
                      stroke="rgb(var(--chart-1))"
                      strokeWidth={2.5}
                      fill="url(#revenue-fill)"
                      activeDot={{ r: 5, strokeWidth: 2, stroke: 'rgb(var(--surface))' }}
                      dot={false}
                      isAnimationActive={!reducedMotion}
                      animationDuration={500}
                    />
                    <Line
                      type="monotone"
                      dataKey="refundedKobo"
                      name="Refunded"
                      stroke="rgb(var(--chart-2))"
                      strokeWidth={2}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: 'rgb(var(--surface))' }}
                      dot={false}
                      isAnimationActive={!reducedMotion}
                      animationDuration={500}
                    />
                  </>
                ) : (
                  <>
                    <Bar dataKey="bookingsCreated" name="Requests" fill="rgb(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={!reducedMotion} animationDuration={450} />
                    <Bar dataKey="bookingsCancelled" name="Cancelled" fill="rgb(var(--chart-2))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={!reducedMotion} animationDuration={450} />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
            {isEmpty && (
              <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center text-sm text-gray-500">
                {metric === 'revenue' ? 'No payments or refunds in this period' : 'No booking requests in this period'}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function TrendTooltip({ row, metric, groupBy }: { row: Row; metric: Metric; groupBy: GroupBy }) {
  const lines =
    metric === 'revenue'
      ? [
          { label: 'Collected', value: naira(row.collectedKobo), color: SERIES.revenue[0].color },
          { label: 'Refunded', value: naira(row.refundedKobo), color: SERIES.revenue[1].color },
        ]
      : [
          { label: 'Requests', value: count(row.bookingsCreated), color: SERIES.bookings[0].color },
          { label: 'Cancelled', value: count(row.bookingsCancelled), color: SERIES.bookings[1].color },
        ];
  const total =
    metric === 'revenue'
      ? { label: 'Net', value: naira(row.netRevenueKobo) }
      : { label: 'Booked', value: count(row.bookingsBooked) };
  return (
    <div className="min-w-48 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs shadow-2xl">
      <p className="font-semibold text-white">{fullLabel(row.period, groupBy)}</p>
      <ul className="mt-2 space-y-1">
        {lines.map((line) => (
          <li key={line.label} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-gray-400">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: line.color }} aria-hidden="true" />
              {line.label}
            </span>
            <span className="font-semibold text-white tabular-nums">{line.value}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between gap-4 border-t border-border pt-2">
        <span className="text-gray-400">{total.label}</span>
        <span className="font-bold text-white tabular-nums">{total.value}</span>
      </p>
    </div>
  );
}

function TrendTable({ rows, metric, groupBy }: { rows: Row[]; metric: Metric; groupBy: GroupBy }) {
  const columns =
    metric === 'revenue'
      ? [
          { label: 'Collected', value: (r: Row) => naira(r.collectedKobo) },
          { label: 'Refunded', value: (r: Row) => naira(r.refundedKobo) },
          { label: 'Net', value: (r: Row) => naira(r.netRevenueKobo) },
        ]
      : [
          { label: 'Requests', value: (r: Row) => count(r.bookingsCreated) },
          { label: 'Booked', value: (r: Row) => count(r.bookingsBooked) },
          { label: 'Cancelled', value: (r: Row) => count(r.bookingsCancelled) },
        ];
  return (
    <div className="mx-2 max-h-[260px] overflow-auto rounded-xl border border-border sm:mx-0">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface-raised text-left text-[11px] uppercase tracking-wider text-gray-500">
          <tr>
            <th className="px-4 py-2.5 font-semibold">{groupBy === 'month' ? 'Month' : groupBy === 'week' ? 'Week' : 'Day'}</th>
            {columns.map((c) => (
              <th key={c.label} className="px-4 py-2.5 text-right font-semibold">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {[...rows].reverse().map((row) => (
            <tr key={row.period}>
              <td className="whitespace-nowrap px-4 py-2 text-gray-300">{fullLabel(row.period, groupBy)}</td>
              {columns.map((c) => (
                <td key={c.label} className="whitespace-nowrap px-4 py-2 text-right text-white tabular-nums">{c.value(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
