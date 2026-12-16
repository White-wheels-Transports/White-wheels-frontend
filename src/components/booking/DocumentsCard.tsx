'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Loader2, Mail, Receipt as ReceiptIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import {
  documentKeys,
  documentsPending,
  downloadInvoice,
  downloadReceipt,
  EMAIL_STATUS_LABEL,
  getAdminBookingDocuments,
  getBookingDocuments,
  INVOICE_STATUS_LABEL,
  RECEIPT_STATUS_LABEL,
  resendReceipt,
  type Invoice,
  type Receipt,
} from '@/lib/api/documents';
import { formatCurrency } from '@/lib/utils';
import { Skeleton } from '@/components/ui/Skeleton';

const naira = (kobo: number) => formatCurrency(kobo / 100);
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const RECEIPT_TONE: Record<Receipt['status'], string> = {
  part_payment: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  paid_in_full: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  refund: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
};
export const INVOICE_TONE: Record<Invoice['status'], string> = {
  unpaid: 'border-white/20 bg-white/5 text-gray-300',
  part_paid: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  paid: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  cancelled: 'border-red-500/30 bg-red-500/10 text-red-300',
};

export function StatusPill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;
}

/** Invoice + every receipt of a booking, with downloads (and resend for staff). */
export function DocumentsCard({ bookingId, asStaff = false }: { bookingId: string; asStaff?: boolean }) {
  const client = useQueryClient();
  const key = asStaff ? documentKeys.adminBooking(bookingId) : documentKeys.booking(bookingId);
  const docs = useQuery({
    queryKey: key,
    queryFn: () => (asStaff ? getAdminBookingDocuments(bookingId) : getBookingDocuments(bookingId)),
    // A new receipt takes a few seconds to draw and email: keep checking until it's ready.
    refetchInterval: (q) => (documentsPending(q.state.data) || q.state.data?.receipts.some((r) => r.email.status === 'pending') ? 4000 : false),
  });
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (id: string, run: () => Promise<void>) => {
    setDownloading(id);
    try {
      await run();
    } catch (error) {
      toast.error(extractApiError(error));
    } finally {
      setDownloading(null);
    }
  };

  const resend = useMutation({
    mutationFn: resendReceipt,
    onSuccess: (r) => {
      toast.success(`Receipt ${r.number} queued to ${r.email.to}`);
      void client.invalidateQueries({ queryKey: key });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  const data = docs.data;
  if (docs.isPending) {
    return (
      <article role="status" aria-label="Loading documents" className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <DocumentsHeader asStaff={asStaff} />
        <div className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-border bg-surface-raised p-3.5">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton variant="text" className="w-44" />
            <Skeleton variant="text" className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      </article>
    );
  }
  if (docs.isError) {
    return (
      <article className="rounded-2xl border border-border bg-surface p-5 text-sm text-red-200">
        Documents couldn&apos;t be loaded: {extractApiError(docs.error)}
      </article>
    );
  }
  if (!data || (!data.invoice && data.receipts.length === 0)) return null;

  return (
    <article id="documents" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <DocumentsHeader asStaff={asStaff} />

      <ul className="mt-5 space-y-3">
        {data.invoice && (
          <li className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface-raised p-3.5">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <FileText size={15} className="text-gold" />
                Invoice {data.invoice.number}
                <StatusPill tone={INVOICE_TONE[data.invoice.status]}>{INVOICE_STATUS_LABEL[data.invoice.status]}</StatusPill>
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Total {naira(data.invoice.totalKobo)} · Paid {naira(data.invoice.paidKobo)}
                {data.invoice.balanceKobo > 0 ? ` · Balance ${naira(data.invoice.balanceKobo)}` : ''}
              </p>
            </div>
            <DownloadButton
              busy={downloading === data.invoice.id}
              disabled={!data.invoice.ready}
              onClick={() => void download(data.invoice!.id, () => downloadInvoice(data.invoice!, asStaff))}
            />
          </li>
        )}

        {data.receipts.map((r) => (
          <li key={r.id} className="rounded-xl border border-border bg-surface-raised p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                  <ReceiptIcon size={15} className="text-gold" />
                  {r.status === 'refund' ? 'Refund receipt' : 'Receipt'} {r.number}
                  <StatusPill tone={RECEIPT_TONE[r.status]}>{RECEIPT_STATUS_LABEL[r.status]}</StatusPill>
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  {r.status === 'refund' ? 'Refunded' : 'Paid'} {naira(r.amountKobo)} on {when(r.paidAt)} · {r.method}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {r.status === 'refund'
                    ? `Refunded so far ${naira(r.refundedToDateKobo)} of ${naira(r.paidToDateKobo)} paid`
                    : `Paid so far ${naira(r.paidToDateKobo)} of ${naira(r.totalKobo)}${r.balanceKobo > 0 ? ` · Balance ${naira(r.balanceKobo)}` : ''}`}
                </p>
                <p className={`mt-1 flex items-center gap-1.5 text-[11px] ${r.email.status === 'failed' ? 'text-red-300' : 'text-gray-500'}`}>
                  <Mail size={12} />
                  {EMAIL_STATUS_LABEL[r.email.status]}
                  {r.email.status === 'sent' && r.email.to ? ` to ${r.email.to}` : ''}
                  {asStaff && r.email.lastError && r.email.status !== 'sent' ? ` · ${r.email.lastError}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-stretch gap-2">
                {asStaff && r.email.to && (
                  <button
                    type="button"
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(r.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-gray-300 hover:border-gold/40 hover:text-gold disabled:opacity-50"
                  >
                    <Mail size={13} /> Resend
                  </button>
                )}
                <DownloadButton busy={downloading === r.id} disabled={!r.ready} onClick={() => void download(r.id, () => downloadReceipt(r, asStaff))} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

function DownloadButton({ busy, disabled, onClick }: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      title={disabled ? 'Preparing the PDF…' : 'Download PDF'}
      className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-50"
    >
      {busy || disabled ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
      {disabled ? 'Preparing' : 'PDF'}
    </button>
  );
}

function DocumentsHeader({ asStaff }: { asStaff?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><FileText size={18} /></span>
      <div>
        <h2 className="font-bold text-white">Invoice &amp; receipts</h2>
        <p className="mt-1 text-xs text-gray-500">A new receipt for every payment{asStaff ? '' : ', also emailed to you'}</p>
      </div>
    </div>
  );
}
