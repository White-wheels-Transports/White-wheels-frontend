'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, Download, Loader2, Mail, RotateCcw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import { useDebounced } from '@/hooks/useDebounced';
import {
  documentKeys,
  downloadInvoice,
  downloadReceipt,
  EMAIL_STATUS_LABEL,
  INVOICE_STATUS_LABEL,
  JOB_LABEL,
  listJobs,
  RECEIPT_STATUS_LABEL,
  resendReceipt,
  retryJob,
  searchInvoices,
  searchReceipts,
  type EmailStatus,
  type InvoiceStatus,
  type ReceiptStatus,
} from '@/lib/api/documents';
import { INVOICE_TONE, RECEIPT_TONE, StatusPill } from '@/components/booking/DocumentsCard';
import { CellMain, CellSub, Table, TableCard, TableMessage, TablePager, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/DataTable';
import { Select } from '@/components/ui/Select';
import { formatCurrency } from '@/lib/utils';

const naira = (kobo: number) => formatCurrency(kobo / 100);
const when = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm') : '—');
const day = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy') : '—');
const EMAIL_TONE: Record<EmailStatus, string> = {
  sent: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  pending: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  no_email: 'border-white/15 bg-white/5 text-gray-400',
  failed: 'border-red-500/30 bg-red-500/10 text-red-300',
};
const iconButton =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50';
type Tab = 'receipts' | 'invoices' | 'jobs';

export default function DocumentsPage() {
  const [tab, setTab] = useState<Tab>('receipts');
  const jobs = useQuery({ queryKey: documentKeys.jobs('failed'), queryFn: () => listJobs('failed'), refetchInterval: 60_000 });
  const failed = jobs.data?.counts.failed ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white">Receipts &amp; invoices</h1>
          <p className="mt-1 text-sm text-gray-400">Every receipt and invoice, emailed to the customer the booking is for.</p>
        </div>
        {jobs.data && (
          <p className="rounded-xl border border-border bg-surface px-4 py-2 text-xs text-gray-400">
            Emails today: <span className="font-bold text-white">{jobs.data.mail.sent}</span> of {jobs.data.mail.limit}
            {jobs.data.mail.sent >= jobs.data.mail.limit && <span className="ml-1 text-amber-300">· the rest go out tomorrow</span>}
          </p>
        )}
      </div>

      <div className="flex gap-1 rounded-xl border border-border bg-surface p-1 text-sm">
        {(
          [
            ['receipts', 'Receipts'],
            ['invoices', 'Invoices'],
            ['jobs', failed ? `Failed tasks (${failed})` : 'Failed tasks'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`flex-1 rounded-lg px-3 py-2 font-semibold transition-colors ${tab === value ? 'bg-gold text-black' : value === 'jobs' && failed ? 'text-red-300 hover:text-red-200' : 'text-gray-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'receipts' && <Receipts />}
      {tab === 'invoices' && <Invoices />}
      {tab === 'jobs' && <Jobs />}
    </div>
  );
}

function SearchBar({ value, onChange, placeholder, children }: { value: string; onChange: (v: string) => void; placeholder: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2">
      <label className="relative min-w-[16rem] flex-1">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-gray-600"
        />
      </label>
      {children}
    </div>
  );
}

const selectClass = 'h-[42px] w-48';

function useDownload() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    try {
      await fn();
    } catch (error) {
      toast.error(extractApiError(error));
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

function Receipts() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReceiptStatus | ''>('');
  const [emailStatus, setEmailStatus] = useState<EmailStatus | ''>('');
  const [page, setPage] = useState(1);
  const q = { search: useDebounced(search.trim()), status, emailStatus, page, limit: 20 };
  const list = useQuery({ queryKey: documentKeys.receipts(q), queryFn: () => searchReceipts(q), placeholderData: keepPreviousData });
  const { busy, run } = useDownload();
  const resend = useMutation({
    mutationFn: resendReceipt,
    onSuccess: (r) => {
      toast.success(`Receipt ${r.number} queued to ${r.email.to}`);
      void client.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  return (
    <section className="space-y-3">
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Receipt no, booking or payment reference, customer name, email or phone">
        <Select
          ariaLabel="Payment"
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          className={selectClass}
          options={[{ value: '' as const, label: 'All receipts' }, { value: 'part_payment' as const, label: 'Part payment' }, { value: 'paid_in_full' as const, label: 'Paid in full' }, { value: 'refund' as const, label: 'Refunds' }]}
        />
        <Select
          ariaLabel="Email status"
          value={emailStatus}
          onChange={(v) => { setEmailStatus(v); setPage(1); }}
          className={selectClass}
          options={[{ value: '' as const, label: 'Any email status' }, ...(Object.keys(EMAIL_STATUS_LABEL) as EmailStatus[]).map((s) => ({ value: s, label: EMAIL_STATUS_LABEL[s] }))]}
        />
      </SearchBar>

      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : (
        <TableCard footer={list.data && <TablePager page={list.data.page} limit={list.data.limit} total={list.data.total} onPage={setPage} />}>
          <Table minWidth={940}>
            <THead>
              <Th>Receipt</Th>
              <Th>Booking</Th>
              <Th>Customer</Th>
              <Th align="right">Amount paid</Th>
              <Th align="right">Balance</Th>
              <Th>Email</Th>
              <Th align="right"><span className="sr-only">Actions</span></Th>
            </THead>
            <TBody>
              {list.isPending ? (
                <TableSkeleton colSpan={7} />
              ) : list.data.items.length === 0 ? (
                <TableMessage colSpan={7}>No receipts match.</TableMessage>
              ) : (
                list.data.items.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <CellMain>No. {r.number}</CellMain>
                      <CellSub className="whitespace-nowrap" title={`Paid ${when(r.paidAt)} · payment ${r.paymentReference}`}>{day(r.paidAt)}</CellSub>
                    </Td>
                    <Td>
                      <Link href={`/admin/bookings/${r.bookingId}`} className="whitespace-nowrap font-semibold text-gold hover:underline">{r.bookingReference}</Link>
                      <div className="mt-1"><StatusPill tone={RECEIPT_TONE[r.status]}>{RECEIPT_STATUS_LABEL[r.status]}</StatusPill></div>
                    </Td>
                    <Td className="max-w-[15rem]">
                      <p className="truncate font-medium text-white">{r.customer.name}</p>
                      <CellSub>{r.customer.email ?? r.customer.phone ?? '—'}</CellSub>
                    </Td>
                    <Td align="right" className="max-w-[12rem]">
                      <CellMain className="tabular-nums">{naira(r.amountKobo)}</CellMain>
                      <CellSub title={r.method}>{r.method}</CellSub>
                    </Td>
                    <Td align="right">
                      {r.status === 'refund' ? (
                        <p className="whitespace-nowrap font-semibold text-sky-300">Refunded</p>
                      ) : r.balanceKobo === 0 ? (
                        <p className="whitespace-nowrap font-semibold text-emerald-300">Settled</p>
                      ) : (
                        <CellMain className="tabular-nums">{naira(r.balanceKobo)}</CellMain>
                      )}
                      <CellSub className="whitespace-nowrap tabular-nums">of {naira(r.totalKobo)}</CellSub>
                    </Td>
                    <Td className="max-w-[13rem]">
                      <StatusPill tone={EMAIL_TONE[r.email.status]}>{EMAIL_STATUS_LABEL[r.email.status]}</StatusPill>
                      {r.email.lastError && r.email.status !== 'sent' ? (
                        <CellSub className="text-red-300" title={r.email.lastError}>{r.email.lastError}</CellSub>
                      ) : r.email.sentAt ? (
                        <CellSub className="whitespace-nowrap">{when(r.email.sentAt)}{r.email.sends > 1 ? ` · ${r.email.sends}×` : ''}</CellSub>
                      ) : null}
                    </Td>
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        {r.customer.email && (
                          <button type="button" title={`Email again to ${r.customer.email}`} aria-label="Resend receipt" disabled={resend.isPending} onClick={() => resend.mutate(r.id)} className={`${iconButton} w-8 !px-0 border-border text-gray-300 hover:border-gold/40 hover:text-gold`}>
                            <Mail size={14} />
                          </button>
                        )}
                        <button type="button" title="Download PDF" aria-label="Download receipt PDF" disabled={busy === r.id} onClick={() => void run(r.id, () => downloadReceipt(r, true))} className={`${iconButton} border-gold/40 text-gold hover:bg-gold/10`}>
                          {busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} PDF
                        </button>
                      </div>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}

function Invoices() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [page, setPage] = useState(1);
  const q = { search: useDebounced(search.trim()), status, page, limit: 20 };
  const list = useQuery({ queryKey: documentKeys.invoices(q), queryFn: () => searchInvoices(q), placeholderData: keepPreviousData });
  const { busy, run } = useDownload();

  return (
    <section className="space-y-3">
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Invoice no (INV-0001), booking reference, customer name, email or phone">
        <Select
          ariaLabel="Invoice status"
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          className={selectClass}
          options={[{ value: '' as const, label: 'All invoices' }, ...(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map((s) => ({ value: s, label: INVOICE_STATUS_LABEL[s] }))]}
        />
      </SearchBar>
      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : (
        <TableCard footer={list.data && <TablePager page={list.data.page} limit={list.data.limit} total={list.data.total} onPage={setPage} />}>
          <Table minWidth={900}>
            <THead>
              <Th>Invoice</Th>
              <Th>Booking</Th>
              <Th>Customer</Th>
              <Th align="right">Total</Th>
              <Th align="right">Paid</Th>
              <Th align="right">Balance</Th>
              <Th align="right"><span className="sr-only">Download</span></Th>
            </THead>
            <TBody>
              {list.isPending ? (
                <TableSkeleton colSpan={7} />
              ) : list.data.items.length === 0 ? (
                <TableMessage colSpan={7}>No invoices match.</TableMessage>
              ) : (
                list.data.items.map((i) => (
                  <Tr key={i.id}>
                    <Td>
                      <CellMain>{i.number}</CellMain>
                      <CellSub className="whitespace-nowrap">Updated {when(i.updatedAt)}</CellSub>
                    </Td>
                    <Td>
                      <Link href={`/admin/bookings/${i.bookingId}`} className="whitespace-nowrap font-semibold text-gold hover:underline">{i.bookingReference}</Link>
                      <div className="mt-1"><StatusPill tone={INVOICE_TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</StatusPill></div>
                    </Td>
                    <Td className="max-w-[15rem]">
                      <p className="truncate font-medium text-white">{i.customer.name}</p>
                      <CellSub>{i.customer.email ?? i.customer.phone ?? '—'}</CellSub>
                    </Td>
                    <Td align="right"><CellMain className="tabular-nums">{naira(i.totalKobo)}</CellMain></Td>
                    <Td align="right"><p className="whitespace-nowrap tabular-nums text-white">{naira(i.paidKobo)}</p></Td>
                    <Td align="right">
                      {i.balanceKobo === 0 ? (
                        <p className="whitespace-nowrap font-semibold text-emerald-300">Settled</p>
                      ) : (
                        <p className="whitespace-nowrap font-semibold tabular-nums text-amber-300">{naira(i.balanceKobo)}</p>
                      )}
                    </Td>
                    <Td align="right">
                      <button type="button" title="Download PDF" aria-label="Download invoice PDF" disabled={busy === i.id} onClick={() => void run(i.id, () => downloadInvoice(i, true))} className={`${iconButton} border-gold/40 text-gold hover:bg-gold/10`}>
                        {busy === i.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} PDF
                      </button>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}

function Jobs() {
  const client = useQueryClient();
  const jobs = useQuery({ queryKey: documentKeys.jobs('failed'), queryFn: () => listJobs('failed') });
  const retry = useMutation({
    mutationFn: retryJob,
    onSuccess: () => {
      toast.success('Queued again. It runs within a minute.');
      void client.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  if (jobs.isPending) {
    return (
      <section role="status" aria-label="Loading background tasks" className="space-y-3">
        <div className="h-3 w-3/4 animate-pulse rounded bg-surface-raised/70" />
        {[0, 1].map((i) => (
          <div key={i} className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 animate-pulse rounded bg-surface-raised" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-surface-raised" />
              <div className="h-2.5 w-48 animate-pulse rounded bg-surface-raised/70" />
            </div>
            <div className="h-8 w-24 animate-pulse rounded-lg bg-surface-raised" />
          </div>
        ))}
      </section>
    );
  }
  if (jobs.isError) return <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(jobs.error)}</p>;
  const { items, counts } = jobs.data;

  return (
    <section className="space-y-3">
      <p className="text-xs text-gray-500">
        Background tasks retry by themselves (after 1, 5, 15, 60 and 180 minutes). Only those that still failed are listed here.
        Waiting: {counts.pending} · Running: {counts.running} · Done: {counts.done}
      </p>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-gray-500">Nothing has failed. 🎉</p>
      ) : (
        <ul className="space-y-3">
          {items.map((job) => (
            <li key={job.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-red-500/25 bg-surface p-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-semibold text-white"><AlertTriangle size={15} className="text-red-300" />{JOB_LABEL[job.type] ?? job.type}</p>
                <p className="mt-1 break-words text-sm text-red-200">{job.lastError ?? 'Unknown error'}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {job.attempts} attempts · last {when(job.updatedAt)}
                  {job.bookingId && <> · <Link href={`/admin/bookings/${job.bookingId}`} className="text-gold hover:underline">open booking</Link></>}
                </p>
              </div>
              <button type="button" disabled={retry.isPending} onClick={() => retry.mutate(job.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-50">
                <RotateCcw size={13} /> Try again
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
