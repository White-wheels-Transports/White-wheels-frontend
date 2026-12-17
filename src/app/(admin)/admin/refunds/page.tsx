'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle2, Clock3, HandCoins, Landmark, Search } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { cn, formatCurrency } from '@/lib/utils';
import { extractApiError } from '@/lib/api/client';
import { useDebounced } from '@/hooks/useDebounced';
import {
  basisName,
  channelName,
  listRefunds,
  listRefundsNeedingAttention,
  providerName,
  refundKeys,
  type AttentionRefund,
  type RefundHistoryQuery,
  type RefundStatus,
} from '@/lib/api/refunds';
import { REFUND_STATUS_LABEL, REFUND_STATUS_STYLE, RefundActions, RefundStatusBadge } from '@/components/admin/RefundActions';
import { badgeLabel } from '@/components/ui/Badge';
import { DateRangePicker, rangeToIso, type DateRangeValue } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { CellMain, CellSub, Table, TableCard, TableMessage, TablePager, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/DataTable';

const PROBLEM: Record<AttentionRefund['problem'], { title: string; help: string; icon: typeof AlertTriangle; tone: string }> = {
  failed: {
    title: 'Refund failed',
    help: 'The provider refused it. Retry with the same provider, or pay the customer yourself and mark it paid out.',
    icon: AlertTriangle,
    tone: 'text-red-300',
  },
  stuck: {
    title: 'Taking too long',
    help: 'The provider accepted it but has not finished. Check now, or contact the provider with the references below.',
    icon: Clock3,
    tone: 'text-sky-200',
  },
  manual: {
    title: 'Pay by hand',
    help: 'Send this amount to the customer (e.g. bank transfer), then mark it paid out.',
    icon: HandCoins,
    tone: 'text-gold',
  },
};

const when = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm') : '—');

function Detail({ label, value, mono = false }: { label: string; value: string | null; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-gray-500">{label}</dt>
      <dd className={`mt-0.5 truncate text-sm text-white ${mono ? 'font-mono text-[13px]' : ''}`} title={value ?? undefined}>
        {value || '—'}
      </dd>
    </div>
  );
}

function RefundCard({ refund, privileged }: { refund: AttentionRefund; privileged: boolean }) {
  const problem = PROBLEM[refund.problem];
  const Icon = problem.icon;
  const pay = refund.payment;
  const method = pay ? (pay.provider === 'offline' ? channelName(pay.offlineMethod) : channelName(pay.channel)) : null;

  return (
    <article className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon size={18} className={`mt-0.5 shrink-0 ${problem.tone}`} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold text-white">{formatCurrency(refund.amountKobo / 100)}</h2>
              <RefundStatusBadge refund={refund} />
            </div>
            <p className={`mt-0.5 text-sm font-semibold ${problem.tone}`}>{problem.title}</p>
            <p className="mt-1 max-w-xl text-xs leading-5 text-gray-400">{problem.help}</p>
          </div>
        </div>
        <Link href={`/admin/bookings/${refund.booking.id}`} className="text-sm font-semibold text-gold hover:underline">
          Booking {refund.booking.reference || refund.booking.id.slice(-6)}
        </Link>
      </div>

      <dl className="mt-4 grid gap-3 rounded-xl border border-border bg-surface-raised/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="Refund reference" value={refund.reference} mono />
        <Detail label="Requested" value={when(refund.createdAt)} />
        <Detail label="Reason" value={refund.reason} />
        <Detail label="Last checked" value={refund.status === 'pending' ? when(refund.checkedAt ?? null) : null} />
      </dl>

      <div className="mt-3 rounded-xl border border-border p-4">
        <div className="mb-3 flex items-center gap-2">
          <Landmark size={14} className="text-gold" />
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Original payment</p>
        </div>
        {pay ? (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Paid through" value={providerName(pay.provider)} />
            <Detail label="Method" value={method} />
            <Detail label="Amount paid" value={formatCurrency(pay.amountKobo / 100)} />
            <Detail label="Our reference" value={pay.reference} mono />
            <Detail label={`${providerName(pay.provider)} reference`} value={pay.providerReference} mono />
            <Detail label="Paid on" value={when(pay.paidAt)} />
          </dl>
        ) : (
          <p className="text-sm text-gray-500">Payment record not found.</p>
        )}
      </div>

      <div className="mt-4">
        <RefundActions refund={refund} privileged={privileged} />
        {!privileged && refund.problem !== 'stuck' && (
          <p className="mt-2 text-xs text-gray-500">An admin or sub-admin can retry it or mark it paid out.</p>
        )}
      </div>
    </article>
  );
}

type Tab = 'attention' | 'all';

export default function AdminRefundsPage() {
  const [tab, setTab] = useState<Tab>('attention');
  const attention = useQuery({
    queryKey: refundKeys.attention,
    queryFn: listRefundsNeedingAttention,
    refetchInterval: 60_000,
  });
  const open = attention.data?.length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white">Refunds</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-400">
          Refunds go back through the provider that took the payment and are re-checked with it automatically. Anything
          that fails, stalls or must be paid by hand needs a person; every refund ever issued is kept under All refunds.
        </p>
      </div>

      <div className="flex gap-1 rounded-xl border border-border bg-surface p-1 text-sm">
        {(
          [
            ['attention', open ? `Needs attention (${open})` : 'Needs attention'],
            ['all', 'All refunds'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              'flex-1 rounded-lg px-3 py-2 font-semibold transition-colors',
              tab === value ? 'bg-gold text-black' : value === 'attention' && open ? 'text-amber-300 hover:text-amber-200' : 'text-gray-400 hover:text-white',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'attention' ? <AttentionList query={attention} /> : <History />}
    </div>
  );
}

function AttentionList({ query }: { query: UseQueryResult<AttentionRefund[]> }) {
  const role = useAuthStore((state) => state.user?.role);
  const privileged = role === 'admin' || role === 'sub_admin';
  const { data, isLoading, isError } = query;
  return (
    <div className="space-y-4">
      {isLoading && [0, 1].map((i) => <RefundCardSkeleton key={i} />)}
      {isError && <p className="rounded-2xl border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200">Could not load refunds. Try again shortly.</p>}
      {data && data.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-border bg-surface px-6 py-14 text-center">
          <CheckCircle2 size={28} className="text-green-400" />
          <p className="mt-3 font-semibold text-white">All refunds are on track</p>
          <p className="mt-1 text-sm text-gray-500">Nothing needs a person right now. Past refunds are under All refunds.</p>
        </div>
      )}
      {data?.map((refund) => <RefundCard key={refund.id} refund={refund} privileged={privileged} />)}
    </div>
  );
}

const bar = 'animate-pulse rounded bg-surface-raised';

/** A refund card while loading: amount and status, the facts strip, the original payment, the actions. */
function RefundCardSkeleton() {
  const fact = (key: number) => (
    <div key={key} className="space-y-2">
      <div className={`h-2.5 w-24 ${bar}`} />
      <div className={`h-3.5 w-32 ${bar}`} />
    </div>
  );
  return (
    <article role="status" aria-label="Loading refunds" className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className={`h-5 w-28 ${bar}`} />
            <div className="h-5 w-16 animate-pulse rounded-full bg-surface-raised" />
          </div>
          <div className={`h-3.5 w-28 ${bar}`} />
          <div className={`h-3 w-96 max-w-full ${bar}`} />
        </div>
        <div className={`h-4 w-36 ${bar}`} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-border p-4 lg:grid-cols-4">{[0, 1, 2, 3].map(fact)}</div>
      <div className="mt-3 rounded-xl border border-border p-4">
        <div className={`h-3 w-36 ${bar}`} />
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map(fact)}</div>
      </div>
      <div className="mt-4 flex gap-2">
        <div className="h-8 w-36 animate-pulse rounded-lg bg-surface-raised" />
        <div className="h-8 w-28 animate-pulse rounded-lg bg-surface-raised" />
      </div>
    </article>
  );
}

const STATUSES: RefundStatus[] = ['processed', 'pending', 'pending_manual', 'failed'];
const fieldClass = 'rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-white placeholder:text-gray-600';

function History() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<RefundStatus | ''>('');
  const [range, setRange] = useState<DateRangeValue>({ from: '', to: '' });
  const [page, setPage] = useState(1);
  const searchTerm = useDebounced(search.trim());
  const q: RefundHistoryQuery = {
    page,
    limit: 20,
    status,
    search: searchTerm,
    // Whole days in the admin's local time.
    ...rangeToIso(range),
  };
  const list = useQuery({ queryKey: refundKeys.history(q), queryFn: () => listRefunds(q), placeholderData: keepPreviousData });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <section className="space-y-4">
      {/* Totals per status; click one to filter by it. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STATUSES.map((s) => {
          const t = list.data?.summary[s];
          const active = status === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => reset(setStatus)(active ? '' : s)}
              className={cn(
                'rounded-2xl border bg-surface p-4 text-left transition-colors',
                active ? 'border-gold/60 ring-1 ring-gold/40' : 'border-border hover:border-gold/30',
              )}
            >
              <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold', REFUND_STATUS_STYLE[s])}>{REFUND_STATUS_LABEL[s]}</span>
              <p className="mt-2 text-lg font-black tabular-nums text-white">{t ? formatCurrency(t.amountKobo / 100) : '—'}</p>
              <p className="text-xs text-gray-500">{t ? `${t.count} refund${t.count === 1 ? '' : 's'}` : ' '}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:flex">
        <label className="relative col-span-2 lg:flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={search}
            onChange={(e) => reset(setSearch)(e.target.value)}
            placeholder="Refund or provider reference, booking reference or customer"
            className={cn(fieldClass, 'w-full pl-9')}
          />
        </label>
        <Select
          ariaLabel="Status"
          value={status}
          onChange={reset(setStatus)}
          className="lg:w-44"
          options={[{ value: '' as const, label: 'Any status' }, ...STATUSES.map((s) => ({ value: s, label: REFUND_STATUS_LABEL[s] }))]}
        />
        <DateRangePicker value={range} onChange={reset(setRange)} noFuture ariaLabel="Requested between" className="lg:w-60" />
      </div>

      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : (
        <TableCard footer={list.data && <TablePager page={list.data.page} limit={list.data.limit} total={list.data.total} onPage={setPage} />}>
          <Table minWidth={980}>
            <THead>
              <Th>Refund</Th>
              <Th>Booking</Th>
              <Th align="right">Amount</Th>
              <Th>Status</Th>
              <Th>Reason</Th>
              <Th>Issued by</Th>
            </THead>
            <TBody>
              {list.isPending ? (
                <TableSkeleton colSpan={6} />
              ) : list.data.items.length === 0 ? (
                <TableMessage colSpan={6}>No refunds match.</TableMessage>
              ) : (
                list.data.items.map((r) => {
                  const pay = r.payment;
                  const method = pay ? (pay.provider === 'offline' ? channelName(pay.offlineMethod) : channelName(pay.channel)) : null;
                  return (
                    <Tr key={r.id}>
                      <Td>
                        <CellMain mono>{r.reference}</CellMain>
                        <CellSub className="whitespace-nowrap">Requested {when(r.createdAt)}</CellSub>
                      </Td>
                      <Td className="max-w-[14rem]">
                        <Link href={`/admin/bookings/${r.booking.id}`} className="whitespace-nowrap font-semibold text-gold hover:underline">
                          {r.booking.reference || r.booking.id.slice(-6)}
                        </Link>
                        <CellSub>{r.booking.customerName || '—'}</CellSub>
                      </Td>
                      <Td align="right">
                        <CellMain className="tabular-nums">{formatCurrency(r.amountKobo / 100)}</CellMain>
                        <CellSub className="whitespace-nowrap" title={pay ? `Payment ${pay.reference}` : undefined}>
                          {providerName(r.provider)}{method ? ` · ${method}` : ''}
                        </CellSub>
                      </Td>
                      <Td>
                        <RefundStatusBadge refund={r} />
                        <CellSub className="whitespace-nowrap" title={r.providerRefundReference ? `${providerName(r.provider)} refund id ${r.providerRefundReference}` : undefined}>
                          {r.status === 'processed'
                            ? `Paid ${when(r.processedAt)}`
                            : r.status === 'pending'
                              ? `Checked ${when(r.checkedAt ?? null)}`
                              : r.retryOf
                                ? 'Retry of an earlier refund'
                                : r.providerRefundReference
                                  ? `Ref ${r.providerRefundReference}`
                                  : ' '}
                        </CellSub>
                      </Td>
                      <Td className="max-w-[14rem]">
                        <p className="truncate text-white">
                          {basisName(r.basis)}
                          {r.basis === 'policy' && r.policyPercent !== null && r.policyPercent !== undefined ? ` · ${r.policyPercent}%` : ''}
                        </p>
                        <CellSub title={r.reason}>{r.reason}</CellSub>
                      </Td>
                      <Td>
                        <p className="whitespace-nowrap text-white">{r.initiatedBy?.name ?? 'System'}</p>
                        <CellSub>{r.initiatedBy ? (r.initiatedBy.role ? badgeLabel(r.initiatedBy.role) : '—') : 'Automatic'}</CellSub>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </TBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}
