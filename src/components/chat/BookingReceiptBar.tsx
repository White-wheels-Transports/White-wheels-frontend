'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import { documentKeys, documentsPending, downloadReceipt, getBookingDocuments } from '@/lib/api/documents';

/**
 * Sits above a customer's chat when it was opened for a booking: the booking
 * reference and a one-tap download of the newest receipt.
 */
export function BookingReceiptBar({ bookingId }: { bookingId: string }) {
  const docs = useQuery({
    queryKey: documentKeys.booking(bookingId),
    queryFn: () => getBookingDocuments(bookingId),
    refetchInterval: (q) => (documentsPending(q.state.data) || !q.state.data?.receipts.length ? 4000 : false),
  });
  const [busy, setBusy] = useState(false);
  const latest = docs.data?.receipts.at(-1);
  const reference = latest?.bookingReference ?? docs.data?.invoice?.bookingReference;

  const download = async () => {
    if (!latest) return;
    setBusy(true);
    try {
      await downloadReceipt(latest);
    } catch (error) {
      toast.error(extractApiError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-gold/5 px-4 py-2">
      <p className="min-w-0 truncate text-xs text-gray-400">
        Booking <span className="font-semibold text-white">{reference ?? '…'}</span>
        {latest && <> · Receipt {latest.number}</>}
      </p>
      <button
        type="button"
        onClick={() => void download()}
        disabled={!latest?.ready || busy}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gold/40 px-2.5 py-1 text-xs font-semibold text-gold transition-colors hover:bg-gold/10 disabled:opacity-50"
      >
        {busy || (latest && !latest.ready) ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
        {latest && !latest.ready ? 'Preparing receipt' : 'Download receipt'}
      </button>
    </div>
  );
}
