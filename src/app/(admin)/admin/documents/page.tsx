'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, Download, Loader2, Mail, RotateCcw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import {
  documentKeys,
  downloadInvoice,
  downloadReceipt,
  EMAIL_STATUS_LABEL,
  INVOICE_STATUS_LABEL,
  JOB_LABEL,
  listJobs,
  resendReceipt,
  retryJob,
  searchInvoices,
  searchReceipts,
  type EmailStatus,
  type InvoiceStatus,
  type ReceiptStatus,
} from '@/lib/api/documents';
import { INVOICE_TONE, RECEIPT_TONE, StatusPill } from '@/components/booking/DocumentsCard';
import { formatCurrency } from '@/lib/utils';

const naira = (kobo: number) => formatCurrency(kobo / 100);
const when = (iso: string | null) => (iso ? format(new Date(iso), 'd MMM yyyy, HH:mm') : '—');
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

const selectClass = 'rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-white';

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

function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border border-border px-3 py-1.5 text-gray-300 disabled:opacity-40">Previous</button>
      <span className="text-gray-500">Page {page} of {totalPages}</span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-lg border border-border px-3 py-1.5 text-gray-300 disabled:opacity-40">Next</button>
    </div>
  );
}

function Receipts() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReceiptStatus | ''>('');
  const [emailStatus, setEmailStatus] = useState<EmailStatus | ''>('');
  const [page, setPage] = useState(1);
  const q = { search: search.trim(), status, emailStatus, page, limit: 20 };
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
        <select value={status} onChange={(e) => { setStatus(e.target.value as ReceiptStatus | ''); setPage(1); }} className={selectClass}>
          <option value="">All payments</option>
          <option value="part_payment">Part payment</option>
          <option value="paid_in_full">Paid in full</option>
        </select>
        <select value={emailStatus} onChange={(e) => { setEmailStatus(e.target.value as EmailStatus | ''); setPage(1); }} className={selectClass}>
          <option value="">Any email status</option>
          {(Object.keys(EMAIL_STATUS_LABEL) as EmailStatus[]).map((s) => <option key={s} value={s}>{EMAIL_STATUS_LABEL[s]}</option>)}
        </select>
      </SearchBar>

      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : list.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : list.data.items.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-gray-500">No receipts match.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-gray-500">
              <tr className="border-b border-border">
                <th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Email</th><th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold text-white">No. {r.number}</p>
                    <Link href={`/admin/bookings/${r.bookingId}`} className="text-xs text-gold hover:underline">{r.bookingReference}</Link>
                    <p className="mt-1"><StatusPill tone={RECEIPT_TONE[r.status]}>{r.status === 'part_payment' ? 'Part payment' : 'Paid in full'}</StatusPill></p>
                  </td>
                  <td className="px-4 py-3 align-top"><p className="text-white">{r.customer.name}</p><p className="text-xs text-gray-500">{r.customer.email ?? r.customer.phone ?? '—'}</p></td>
                  <td className="px-4 py-3 align-top"><p className="font-semibold text-white">{naira(r.amountKobo)}</p><p className="text-xs text-gray-500">{when(r.paidAt)} · {r.method}</p><p className="font-mono text-[11px] text-gray-600">{r.paymentReference}</p></td>
                  <td className="px-4 py-3 align-top"><p className="text-white">{naira(r.balanceKobo)}</p><p className="text-xs text-gray-500">of {naira(r.totalKobo)}</p></td>
                  <td className="px-4 py-3 align-top">
                    <p className={r.email.status === 'failed' ? 'text-red-300' : r.email.status === 'sent' ? 'text-emerald-300' : 'text-gray-400'}>{EMAIL_STATUS_LABEL[r.email.status]}</p>
                    {r.email.sentAt && <p className="text-xs text-gray-500">{when(r.email.sentAt)}{r.email.sends > 1 ? ` · sent ${r.email.sends}×` : ''}</p>}
                    {r.email.lastError && r.email.status !== 'sent' && <p className="max-w-[14rem] truncate text-xs text-red-300" title={r.email.lastError}>{r.email.lastError}</p>}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex justify-end gap-2">
                      {r.customer.email && (
                        <button type="button" disabled={resend.isPending} onClick={() => resend.mutate(r.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-gray-300 hover:text-gold disabled:opacity-50"><Mail size={13} /> Resend</button>
                      )}
                      <button type="button" disabled={busy === r.id} onClick={() => void run(r.id, () => downloadReceipt(r, true))} className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-2.5 py-1.5 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-50">
                        {busy === r.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} PDF
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pager page={list.data.page} totalPages={list.data.totalPages} onPage={setPage} />}
    </section>
  );
}

function Invoices() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [page, setPage] = useState(1);
  const q = { search: search.trim(), status, page, limit: 20 };
  const list = useQuery({ queryKey: documentKeys.invoices(q), queryFn: () => searchInvoices(q), placeholderData: keepPreviousData });
  const { busy, run } = useDownload();

  return (
    <section className="space-y-3">
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Invoice no (INV-0001), booking reference, customer name, email or phone">
        <select value={status} onChange={(e) => { setStatus(e.target.value as InvoiceStatus | ''); setPage(1); }} className={selectClass}>
          <option value="">All invoices</option>
          {(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map((s) => <option key={s} value={s}>{INVOICE_STATUS_LABEL[s]}</option>)}
        </select>
      </SearchBar>
      {list.isError ? (
        <p className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{extractApiError(list.error)}</p>
      ) : list.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
      ) : list.data.items.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-gray-500">No invoices match.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-gray-500">
              <tr className="border-b border-border"><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid / balance</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3 text-right">PDF</th></tr>
            </thead>
            <tbody>
              {list.data.items.map((i) => (
                <tr key={i.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold text-white">{i.number}</p>
                    <Link href={`/admin/bookings/${i.bookingId}`} className="text-xs text-gold hover:underline">{i.bookingReference}</Link>
                    <p className="mt-1"><StatusPill tone={INVOICE_TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</StatusPill></p>
                  </td>
                  <td className="px-4 py-3 align-top"><p className="text-white">{i.customer.name}</p><p className="text-xs text-gray-500">{i.customer.email ?? i.customer.phone ?? '—'}</p></td>
                  <td className="px-4 py-3 align-top font-semibold text-white">{naira(i.totalKobo)}</td>
                  <td className="px-4 py-3 align-top"><p className="text-white">{naira(i.paidKobo)}</p><p className="text-xs text-gray-500">Balance {naira(i.balanceKobo)}</p></td>
                  <td className="px-4 py-3 align-top text-xs text-gray-400">{when(i.updatedAt)}</td>
                  <td className="px-4 py-3 text-right align-top">
                    <button type="button" disabled={busy === i.id} onClick={() => void run(i.id, () => downloadInvoice(i, true))} className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-2.5 py-1.5 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-50">
                      {busy === i.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pager page={list.data.page} totalPages={list.data.totalPages} onPage={setPage} />}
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

  if (jobs.isPending) return <div className="h-40 animate-pulse rounded-2xl bg-surface" />;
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
