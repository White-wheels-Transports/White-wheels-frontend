'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Check, HandCoins, RefreshCw, RotateCcw } from 'lucide-react';
import { extractApiError } from '@/lib/api/client';
import {
  checkRefund,
  markRefundPaidOut,
  providerName,
  refundKeys,
  retryRefund,
  type StaffRefund,
} from '@/lib/api/refunds';

export const REFUND_STATUS_STYLE: Record<string, string> = {
  processed: 'border-green-500/30 bg-green-500/10 text-green-300',
  pending: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  pending_manual: 'border-gold/30 bg-gold/10 text-gold',
  failed: 'border-red-400/30 bg-red-400/10 text-red-300',
};

export const REFUND_STATUS_LABEL: Record<string, string> = {
  processed: 'Refunded',
  pending: 'With provider',
  pending_manual: 'To pay by hand',
  failed: 'Failed',
};

export function RefundStatusBadge({ refund }: { refund: StaffRefund }) {
  const label = refund.status === 'failed' && refund.retriedBy ? 'Failed · retried' : (REFUND_STATUS_LABEL[refund.status] ?? refund.status);
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${REFUND_STATUS_STYLE[refund.status] ?? 'border-border text-gray-400'}`}>
      {label}
    </span>
  );
}

/**
 * What staff can do with one refund:
 *  - with the provider: check now (anyone with status rights), mark paid out (admins)
 *  - failed: retry through the same provider, or pay it by hand (admins)
 *  - to pay by hand: mark paid out once the money is sent (admins)
 */
export function RefundActions({
  refund,
  privileged,
  onChanged,
}: {
  refund: StaffRefund;
  privileged: boolean;
  onChanged?: () => void;
}) {
  const client = useQueryClient();
  const done = (message: string) => () => {
    toast.success(message);
    void client.invalidateQueries({ queryKey: refundKeys.all });
    onChanged?.();
  };
  const onError = (error: unknown) => toast.error(extractApiError(error));

  const check = useMutation({
    mutationFn: () => checkRefund(refund.id),
    onSuccess: (result) => {
      done(
        result.status === 'processed'
          ? 'The provider has paid the refund'
          : result.status === 'failed'
            ? 'The provider says this refund failed'
            : 'Still being processed by the provider',
      )();
    },
    onError,
  });
  const retry = useMutation({
    mutationFn: (method: 'provider' | 'manual') => retryRefund(refund.id, method),
    onSuccess: (result) => {
      done(
        result.status === 'pending_manual'
          ? 'Moved to pay by hand. Mark it paid out once the money is sent.'
          : result.status === 'failed'
            ? `${providerName(refund.provider)} refused the refund again`
            : 'Refund sent to the provider again',
      )();
    },
    onError,
  });
  const paidOut = useMutation({
    mutationFn: () => markRefundPaidOut(refund.id),
    onSuccess: done('Refund marked as paid out'),
    onError,
  });
  const busy = check.isPending || retry.isPending || paidOut.isPending;
  const button = 'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50';

  const viaProvider = refund.provider !== 'offline';
  const canRetry = refund.status === 'failed' && !refund.retriedBy;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {refund.status === 'pending' && viaProvider && (
        <button type="button" onClick={() => check.mutate()} disabled={busy} className={`${button} border-border text-white`}>
          <RefreshCw size={13} className={check.isPending ? 'animate-spin' : ''} /> Check now
        </button>
      )}
      {privileged && canRetry && viaProvider && (
        <button type="button" onClick={() => retry.mutate('provider')} disabled={busy} className={`${button} border-gold/30 text-gold`}>
          <RotateCcw size={13} /> Retry with {providerName(refund.provider)}
        </button>
      )}
      {privileged && canRetry && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Pay this refund to the customer yourself (e.g. bank transfer)? It will wait as "to pay by hand" until you mark it paid out.')) {
              retry.mutate('manual');
            }
          }}
          disabled={busy}
          className={`${button} border-border text-white`}
        >
          <HandCoins size={13} /> Pay by hand
        </button>
      )}
      {privileged && ['pending', 'pending_manual'].includes(refund.status) && (
        <button
          type="button"
          onClick={() => {
            if (refund.status === 'pending_manual' || window.confirm('Only mark this paid out if the provider has confirmed the money reached the customer. Continue?')) {
              paidOut.mutate();
            }
          }}
          disabled={busy}
          className={`${button} border-green-500/30 text-green-300`}
        >
          <Check size={13} /> Mark paid out
        </button>
      )}
    </div>
  );
}
