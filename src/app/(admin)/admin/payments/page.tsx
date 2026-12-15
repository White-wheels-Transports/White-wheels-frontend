'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, Info, Loader2, RefreshCw, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, formatCurrency } from '@/lib/utils';
import { extractApiError } from '@/lib/api/client';
import { verifyPayment } from '@/lib/api/payments';
import { providerName } from '@/lib/api/refunds';
import {
  disputeAdvice,
  listLookupProviders,
  listProviderTransactions,
  lookupProviderTransaction,
  OUR_STATUS_LABEL,
  OUTCOME_LABEL,
  OUTCOME_TONE,
  providerTxKeys,
  type ProviderName,
  type ProviderTransaction,
  type ProviderTransactionDetail,
  type ProviderTransactionQuery,
  type TxOutcome,
} from '@/lib/api/provider-transactions';
import { DateRangePicker, rangeToIso, type DateRangeValue } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { CellMain, CellSub, Table, TableCard, TableMessage, TablePager, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/DataTable';

const when = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm') : '—');
const money = (kobo: number | null) => (kobo === null ? '—' : formatCurrency(kobo / 100));
const fieldClass = 'rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-white placeholder:text-gray-600';
const OUTCOMES: TxOutcome[] = ['success', 'failed', 'pending', 'abandoned', 'reversed'];

function OutcomePill({ outcome }: { outcome: TxOutcome }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold', OUTCOME_TONE[outcome])}>
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value);

export default function AdminPaymentsPage() {
  const [text, setText] = useState('');
  /** A reference being looked up at every provider. */
  const [looked, setLooked] = useState('');
  /** A customer email the transaction list is filtered by. */
  const [email, setEmail] = useState('');
  const typedEmail = text.includes('@');

  const search = (value: string) => {
    const v = value.trim();
    if (v.includes('@')) {
      if (!isEmail(v)) return;
      setEmail(v);
      setLooked('');
    } else if (v.length >= 3) {
      setLooked(v);
    }
  };
  const clear = () => {
    setText('');
    setLooked('');
    setEmail('');
  };
  const open = (reference: string) => {
    setText(reference);
    setLooked(reference);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white">Payments</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-400">
          Transactions read live from Paystack and Monnify, matched to our bookings. Use it when a customer asks about a
          payment: nothing here is copied into White Wheels.
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            search(text);
          }}
        >
          <label className="relative flex-1">
            <span className="sr-only">Reference or customer email</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (!e.target.value) clear();
              }}
              placeholder="Payment reference (WWP-…, Paystack id, MNFY|…) or customer email"
              className={cn(fieldClass, 'h-12 w-full pl-9 pr-9', typedEmail && text.length > 3 && !isEmail(text.trim()) && 'border-red-500/50')}
            />
            {text && (
              <button type="button" aria-label="Clear search" onClick={clear} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 hover:bg-surface-raised hover:text-white">
                <X size={14} />
              </button>
            )}
          </label>
          <button type="submit" disabled={typedEmail ? !isEmail(text.trim()) : text.trim().length < 3} className="h-12 rounded-xl bg-gold px-6 text-sm font-bold text-black disabled:opacity-50">
            {typedEmail ? 'Show their payments' : 'Look up'}
          </button>
        </form>
        <p className="mt-2 text-xs text-gray-500">
          A reference finds that payment at both providers; an email lists that customer&apos;s payments below.
        </p>
        {looked && <LookupResult reference={looked} onClear={clear} />}
      </section>

      <Browser email={email} onClearEmail={clear} onOpen={open} />
    </div>
  );
}

function LookupResult({ reference, onClear }: { reference: string; onClear: () => void }) {
  const lookup = useQuery({ queryKey: providerTxKeys.lookup(reference), queryFn: () => lookupProviderTransaction(reference), retry: false });
  if (lookup.isPending) {
    return (
      <p className="mt-4 flex items-center gap-2 text-sm text-gray-400">
        <Loader2 size={15} className="animate-spin" /> Asking the providers…
      </p>
    );
  }
  if (lookup.isError) return <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(lookup.error)}</p>;
  const { matches, unavailable } = lookup.data;
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center justify-between gap-3 text-xs text-gray-500">
        <span>
          Results for <span className="font-mono text-white">{reference}</span>
        </span>
        <button type="button" onClick={onClear} className="inline-flex items-center gap-1 hover:text-white">
          <X size={13} /> Clear
        </button>
      </div>
      {unavailable.length > 0 && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-200">
          {unavailable.map(providerName).join(' and ')} did not answer, so this may be incomplete. Try again shortly.
        </p>
      )}
      {matches.length === 0 ? (
        <p className="rounded-xl border border-border p-6 text-center text-sm text-gray-500">
          No provider has a transaction with this reference. Check it with the customer (their bank alert or receipt).
        </p>
      ) : (
        matches.map((tx) => <TransactionDetail key={`${tx.provider}-${tx.reference}`} tx={tx} />)
      )}
    </div>
  );
}

function Fact({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-gray-500">{label}</dt>
      <dd className={cn('mt-0.5 truncate text-sm text-white', mono && 'font-mono text-[13px]')}>{children}</dd>
    </div>
  );
}

function TransactionDetail({ tx }: { tx: ProviderTransactionDetail }) {
  const client = useQueryClient();
  const recheck = useMutation({
    mutationFn: () => verifyPayment(tx.reference),
    onSuccess: ({ payment }) => {
      toast.success(payment.status === 'success' ? 'Payment credited to the booking' : `Checked: still ${OUR_STATUS_LABEL[payment.status] ?? payment.status}`);
      void client.invalidateQueries({ queryKey: providerTxKeys.all });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  return (
    <article className={cn('rounded-2xl border p-5', tx.mismatch ? 'border-red-500/40 bg-red-500/[0.04]' : 'border-border bg-surface-raised/30')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black tabular-nums text-white">{money(tx.amountKobo)}</h3>
            <OutcomePill outcome={tx.outcome} />
            <span className="text-xs text-gray-500">
              at {providerName(tx.provider)} ({tx.providerStatus})
            </span>
          </div>
          {tx.message && <p className="mt-1 text-sm text-gray-300">“{tx.message}”</p>}
        </div>
        {tx.ours?.booking && (
          <Link href={`/admin/bookings/${tx.ours.booking.id}`} className="text-sm font-semibold text-gold hover:underline">
            Booking {tx.ours.booking.reference}
          </Link>
        )}
      </div>

      <div className={cn('mt-4 flex gap-2 rounded-xl p-3 text-sm', tx.mismatch ? 'bg-red-500/10 text-red-100' : 'bg-white/[0.03] text-gray-300')}>
        {tx.mismatch ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-300" /> : <Info size={16} className="mt-0.5 shrink-0 text-gold" />}
        <p>{disputeAdvice(tx)}</p>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Our reference" mono>{tx.reference || '—'}</Fact>
        <Fact label={`${providerName(tx.provider)} reference`} mono>{tx.providerReference ?? '—'}</Fact>
        <Fact label="Customer name">{tx.customerName ?? '—'}</Fact>
        <Fact label="Customer email">{tx.customerEmail ?? '—'}</Fact>
        <Fact label="Started">{when(tx.createdAt)}</Fact>
        <Fact label="Paid">{when(tx.paidAt)}</Fact>
        <Fact label="Method">{[tx.channel, tx.paymentDetail].filter(Boolean).join(' · ') || '—'}</Fact>
        <Fact label="Provider fee">{money(tx.feesKobo)}</Fact>
        <Fact label="Our record">
          {tx.ours ? `${OUR_STATUS_LABEL[tx.ours.status] ?? tx.ours.status} · ${money(tx.ours.amountKobo)}` : 'Not one of ours'}
        </Fact>
        {tx.ours && tx.ours.refundedKobo > 0 && <Fact label="Refunded by us">{money(tx.ours.refundedKobo)}</Fact>}
      </dl>

      {tx.history.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] uppercase tracking-wider text-gray-500">Checkout steps at {providerName(tx.provider)}</p>
          <ol className="mt-2 space-y-1.5 border-l border-border pl-4">
            {tx.history.map((step, i) => (
              <li key={i} className="text-sm text-gray-300">
                <span className="text-xs tabular-nums text-gray-500">{step.at ? format(new Date(step.at), 'HH:mm:ss') : ''}</span>{' '}
                {step.message}
              </li>
            ))}
          </ol>
        </div>
      )}

      {tx.ours && (tx.mismatch || ['pending', 'initializing', 'review'].includes(tx.ours.status)) && (
        <button
          type="button"
          onClick={() => recheck.mutate()}
          disabled={recheck.isPending}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-semibold text-gold hover:bg-gold/10 disabled:opacity-50"
        >
          <RefreshCw size={14} className={recheck.isPending ? 'animate-spin' : ''} />
          Re-check with {providerName(tx.provider)} and credit if paid
        </button>
      )}
    </article>
  );
}

function Browser({ email, onClearEmail, onOpen }: { email: string; onClearEmail: () => void; onOpen: (reference: string) => void }) {
  const providers = useQuery({ queryKey: providerTxKeys.providers, queryFn: listLookupProviders, staleTime: 5 * 60_000 });
  const [chosen, setChosen] = useState<ProviderName | null>(null);
  const [outcome, setOutcome] = useState<TxOutcome | ''>('');
  const [range, setRange] = useState<DateRangeValue>({ from: '', to: '' });
  const [page, setPage] = useState(1);
  const provider = chosen ?? providers.data?.[0] ?? null;
  useEffect(() => setPage(1), [email]);
  const q: ProviderTransactionQuery | null = provider
    ? {
        provider,
        page,
        limit: 20,
        outcome,
        email,
        ...rangeToIso(range),
      }
    : null;
  const list = useQuery({
    queryKey: q ? providerTxKeys.list(q) : providerTxKeys.all,
    queryFn: () => listProviderTransactions(q!),
    enabled: q !== null,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  // While the provider list loads, the section below renders with its table in
  // skeleton rows (the transactions query waits for a provider), so it doesn't jump.
  if (providers.isError) return <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(providers.error)}</p>;
  if (providers.isSuccess && !provider) return <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-gray-500">No payment provider is set up on this server.</p>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-bold text-white">Recent transactions</h2>
          <p className="text-sm text-gray-500">Newest first, straight from the provider. Click a row for the full record.</p>
        </div>
        {providers.data && providers.data.length > 1 && (
          <div className="flex gap-1 rounded-xl border border-border bg-surface p-1 text-sm">
            {providers.data.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => reset(setChosen)(p)}
                className={cn('rounded-lg px-4 py-1.5 font-semibold transition-colors', p === provider ? 'bg-gold text-black' : 'text-gray-400 hover:text-white')}
              >
                {providerName(p)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {email && (
          <span className="inline-flex h-11 items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 px-3 text-sm text-gold">
            {email}
            <button type="button" aria-label="Show everyone" onClick={onClearEmail} className="rounded p-0.5 hover:bg-gold/20">
              <X size={13} />
            </button>
          </span>
        )}
        <Select
          ariaLabel="Status"
          value={outcome}
          onChange={reset(setOutcome)}
          className="w-44"
          options={[{ value: '' as const, label: 'Any status' }, ...OUTCOMES.map((o) => ({ value: o, label: OUTCOME_LABEL[o] }))]}
        />
        <DateRangePicker value={range} onChange={reset(setRange)} noFuture className="w-60" />
      </div>

      {provider && list.data?.searchedLatest ? (
        <p className="text-xs text-amber-300">
          {providerName(provider)} can only be filtered by status over its newest {list.data.searchedLatest} records. Narrow the dates to search older ones.
        </p>
      ) : null}

      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : (
        <TableCard footer={list.data && <TablePager page={list.data.page} limit={list.data.perPage} total={list.data.total} onPage={setPage} />}>
          <Table minWidth={960}>
            <THead>
              <Th>Started</Th>
              <Th>Reference</Th>
              <Th>Customer</Th>
              <Th align="right">Amount</Th>
              <Th>At {provider ? providerName(provider) : 'provider'}</Th>
              <Th>Our booking</Th>
            </THead>
            <TBody>
              {list.isPending ? (
                <TableSkeleton colSpan={6} />
              ) : list.data.items.length === 0 ? (
                <TableMessage colSpan={6}>No transactions match.</TableMessage>
              ) : (
                list.data.items.map((tx) => <Row key={`${tx.reference}-${tx.providerReference}`} tx={tx} onOpen={onOpen} />)
              )}
            </TBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}

function Row({ tx, onOpen }: { tx: ProviderTransaction; onOpen: (reference: string) => void }) {
  const open = () => onOpen(tx.reference || tx.providerReference || '');
  return (
    <Tr className={cn('cursor-pointer', tx.mismatch && 'bg-red-500/[0.06] hover:bg-red-500/[0.09]')}>
      <Td onClick={open}>
        <p className="whitespace-nowrap text-white">{when(tx.createdAt)}</p>
        <CellSub className="whitespace-nowrap">{tx.paidAt ? `Paid ${format(new Date(tx.paidAt), 'HH:mm')}` : 'Not paid'}</CellSub>
      </Td>
      <Td onClick={open}>
        <CellMain mono>{tx.reference || '—'}</CellMain>
        <CellSub mono>{tx.providerReference ?? ''}</CellSub>
      </Td>
      <Td onClick={open} className="max-w-[14rem]">
        <p className="truncate text-white">{tx.customerName ?? tx.customerEmail ?? '—'}</p>
        <CellSub>{tx.customerName ? tx.customerEmail : ''}</CellSub>
      </Td>
      <Td onClick={open} align="right">
        <CellMain className="tabular-nums">{money(tx.amountKobo)}</CellMain>
        <CellSub className="whitespace-nowrap">{[tx.channel, tx.paymentDetail].filter(Boolean).join(' · ')}</CellSub>
      </Td>
      <Td onClick={open} className="max-w-[13rem]">
        <OutcomePill outcome={tx.outcome} />
        <CellSub title={tx.message ?? undefined}>{tx.message ?? tx.providerStatus}</CellSub>
      </Td>
      <Td className="max-w-[14rem]">
        {tx.ours?.booking ? (
          <>
            <Link href={`/admin/bookings/${tx.ours.booking.id}`} className="whitespace-nowrap font-semibold text-gold hover:underline">
              {tx.ours.booking.reference}
            </Link>
            <CellSub className={tx.mismatch ? 'font-semibold text-red-300' : undefined}>
              {tx.mismatch ? 'Does not match our record' : (OUR_STATUS_LABEL[tx.ours.status] ?? tx.ours.status)}
            </CellSub>
          </>
        ) : (
          <span className="text-xs text-gray-500" onClick={open}>Not one of ours</span>
        )}
      </Td>
    </Tr>
  );
}
