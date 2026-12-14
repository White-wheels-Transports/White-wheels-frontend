'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle2, Clock3, HandCoins, Landmark } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { formatCurrency } from '@/lib/utils';
import {
  channelName,
  listRefundsNeedingAttention,
  providerName,
  refundKeys,
  type AttentionRefund,
} from '@/lib/api/refunds';
import { RefundActions, RefundStatusBadge } from '@/components/admin/RefundActions';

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

export default function AdminRefundsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const privileged = role === 'admin' || role === 'sub_admin';
  const { data, isLoading, isError } = useQuery({
    queryKey: refundKeys.attention,
    queryFn: listRefundsNeedingAttention,
    refetchInterval: 60_000,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-black text-white">Refunds needing attention</h1>
        <p className="mt-1 text-sm text-gray-400">
          Refunds go back through the provider that took the payment. Pending ones are re-checked with the provider
          automatically; anything that fails, stalls or must be paid by hand shows up here.
        </p>
      </div>

      {isLoading && <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface" />}
      {isError && <p className="rounded-2xl border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200">Could not load refunds. Try again shortly.</p>}
      {data && data.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-border bg-surface px-6 py-14 text-center">
          <CheckCircle2 size={28} className="text-green-400" />
          <p className="mt-3 font-semibold text-white">All refunds are on track</p>
          <p className="mt-1 text-sm text-gray-500">Nothing needs a person right now.</p>
        </div>
      )}
      {data?.map((refund) => <RefundCard key={refund.id} refund={refund} privileged={privileged} />)}
    </div>
  );
}
