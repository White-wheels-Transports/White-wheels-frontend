'use client';

import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Car, ChevronLeft, ChevronRight, Package, RefreshCw, Wallet } from 'lucide-react';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { ServiceTag } from '@/components/ui/ServiceTag';
import { extractApiError } from '@/lib/api/client';
import { listMyPayments } from '@/lib/api/payments';
import { formatCurrency, formatDateTime } from '@/lib/utils';

const PAYMENT_KIND: Record<string, string> = { full: 'Paid in full', deposit: 'Deposit', balance: 'Balance' };
const PAGE_SIZE = 5;

/** Every successful payment across the customer's rides and courier orders, newest first. */
export function PaymentHistory() {
  const [page, setPage] = useState(1);
  const payments = useQuery({
    queryKey: ['my-payments', page],
    queryFn: () => listMyPayments(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const data = payments.data;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
        <div>
          <h2 className="text-lg font-bold text-white">Payment history</h2>
          <p className="mt-1 text-sm text-gray-500">Every payment for your trips and parcels</p>
        </div>
        {data && data.totalPages > 1 && (
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <button type="button" aria-label="Newer payments" onClick={() => setPage((p) => p - 1)} disabled={page <= 1 || payments.isFetching} className="rounded-lg border border-border p-1.5 text-white disabled:opacity-40"><ChevronLeft size={15} /></button>
            <span>{page} / {data.totalPages}</span>
            <button type="button" aria-label="Older payments" onClick={() => setPage((p) => p + 1)} disabled={page >= data.totalPages || payments.isFetching} className="rounded-lg border border-border p-1.5 text-white disabled:opacity-40"><ChevronRight size={15} /></button>
          </div>
        )}
      </div>

      {payments.isPending ? (
        <ListSkeleton rows={3} label="Loading payments" />
      ) : payments.isError || !data ? (
        <div className="px-6 py-10 text-center">
          <p className="font-semibold text-white">We couldn&apos;t load your payments</p>
          <p className="mt-2 text-sm text-gray-400">{payments.error ? extractApiError(payments.error) : null}</p>
          <button type="button" onClick={() => void payments.refetch()} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-white hover:border-gold/50">
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : data.items.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gold/10 text-gold"><Wallet size={22} /></div>
          <p className="mt-3 text-sm text-gray-400">No payments yet. They show here, with a receipt for each, once you pay.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.map((payment) => {
            const courier = payment.serviceType === 'courier';
            return (
              <li key={payment.id}>
                <Link href={`/bookings/${payment.bookingId}`} className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-raised/60 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-gray-300">
                      {courier ? <Package size={18} /> : <Car size={18} />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {payment.bookingReference}
                        <span className="ml-2"><ServiceTag type={payment.serviceType} /></span>
                      </p>
                      <p className="mt-1 truncate text-xs text-gray-500">
                        {PAYMENT_KIND[payment.type] ?? payment.type} · {formatDateTime(payment.paidAt ?? payment.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-bold text-white">{formatCurrency(payment.amountKobo / 100)}</span>
                    <ChevronRight size={17} className="text-gray-500 transition-transform group-hover:translate-x-0.5 group-hover:text-gold" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
