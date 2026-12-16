'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bookingStatusLabel } from '@/lib/status';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  MapPin,
  Package,
  Phone,
  UserRound,
  Clock3,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Receipt,
} from 'lucide-react';
import { listAdminCourierRequests, setCourierPrice, type AdminCourierRequest } from '@/lib/api/courier';
import { extractApiError } from '@/lib/api/client';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { decimalInput, digitsOnly } from '@/lib/number-input';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * Staff price the request; the customer pays in their app. Staff never take
 * the payment themselves. The price can change until it is paid.
 */
function CourierPricing({ request }: { request: AdminCourierRequest }) {
  const client = useQueryClient();
  const pay = request.payment;
  const unpaid = !pay || (pay.status === 'pending_payment' && pay.paidKobo === 0);
  const [amount, setAmount] = useState(request.priceKobo ? String(request.priceKobo / 100) : '');
  const save = useMutation({
    mutationFn: () => {
      const naira = Number(amount);
      if (!Number.isFinite(naira) || naira < 1) throw new Error('Enter a price of at least ₦1');
      return setCourierPrice(request.id, Math.round(naira * 100));
    },
    onSuccess: () => {
      toast.success(pay ? 'Price updated' : 'Price set. The customer can now pay in their app.');
      void client.invalidateQueries({ queryKey: ['admin-courier-requests'] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  if (request.status === 'cancelled') return null;
  return (
    <div className="rounded-xl border border-gold/20 bg-gold/5 p-4">
      <div className="flex items-center gap-2">
        <Receipt size={15} className="text-gold" />
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Price & payment</p>
      </div>
      {pay && (
        <p className="mt-2 text-sm text-white">
          {formatCurrency(pay.totalKobo / 100)}
          <span className="text-gray-400"> · </span>
          <Link href={`/admin/bookings/${pay.bookingId}`} className="text-gold hover:underline">
            {pay.paidKobo >= pay.totalKobo ? 'Paid' : bookingStatusLabel(pay.status, { courier: true })}
          </Link>
        </p>
      )}
      {unpaid ? (
        <form onSubmit={(event) => { event.preventDefault(); save.mutate(); }} className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor={`price-${request.id}`}>Price in naira</label>
          <input
            id={`price-${request.id}`}
            {...decimalInput}
            maxLength={12}
            required
            placeholder="Price (₦)"
            value={amount}
            onChange={(event) => setAmount(digitsOnly(event.target.value, 2))}
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white"
          />
          <button type="submit" disabled={save.isPending} className="shrink-0 rounded-lg bg-gold px-3 py-2 text-xs font-bold text-black disabled:opacity-50">
            {save.isPending ? 'Saving…' : pay ? 'Update price' : 'Set price'}
          </button>
        </form>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-gray-500">
        {unpaid ? 'The customer pays this in their app, in full or half. You can change the price until they pay.' : 'Payment has started, so the price is locked.'}
      </p>
      {pay && pay.paidKobo > 0 && (
        <Link href={`/admin/bookings/${pay.bookingId}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold hover:underline">
          Open the order to assign a driver <ChevronRight size={13} />
        </Link>
      )}
    </div>
  );
}


export default function AdminCourierRequestsPage() {
  const [page, setPage] = useState(1);
  const requests = useQuery({
    queryKey: ['admin-courier-requests', page],
    queryFn: () => listAdminCourierRequests(page, 20),
  });
  const data = requests.data;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Operations desk</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">Courier requests</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
            Review each parcel and set its price. The customer then pays in their app; staff never take the payment. Dispatch is arranged once it&apos;s paid.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface-raised/60 px-4 py-3">
          <p className="text-2xl font-black text-white">{requests.isPending ? '—' : data?.total ?? 0}</p>
          <p className="text-xs text-gray-500">requests received</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-bold text-white">All courier requests</h2>
            {data ? (
              <p className="mt-1 text-xs text-gray-500">
                Showing {data.items.length} of {data.total}
              </p>
            ) : (
              <Skeleton variant="text" className="mt-1.5 h-3 w-24" />
            )}
          </div>
        </div>

        {requests.isPending ? (
          <RequestsSkeleton />
        ) : requests.isError ? (
          <div className="px-6 py-14 text-center">
            <p className="font-semibold text-white">Courier requests couldn&apos;t be loaded</p>
            <p className="mt-2 text-sm text-gray-400">{extractApiError(requests.error)}</p>
            <button
              type="button"
              onClick={() => void requests.refetch()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-white hover:border-gold/50"
            >
              <RefreshCw size={14} /> Try again
            </button>
          </div>
        ) : !data?.items.length ? (
          <div className="px-6 py-14 text-center">
            <Package size={28} className="mx-auto text-gray-500" />
            <h3 className="mt-4 font-bold text-white">No courier requests yet</h3>
            <p className="mt-2 text-sm text-gray-400">New requests submitted by customers will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {data.items.map((request) => (
              <li key={request.id} className="p-5 sm:p-6">
                <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">Request {request.id.slice(-8).toUpperCase()}</span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
                        request.status === 'submitted'
                          ? 'bg-blue-400/10 text-blue-300'
                          : request.status === 'priced'
                            ? 'bg-gold/10 text-gold'
                            : 'bg-gray-400/10 text-gray-400'
                      }`}>
                        {request.status}
                      </span>
                      <span className="rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs capitalize text-gray-400">
                        {request.sizeCategory} parcel
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="flex gap-2 rounded-xl border border-border bg-surface-raised/40 p-3">
                        <MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Pickup</p>
                          <p className="mt-1 break-words text-sm text-white">{request.pickupAddress}</p>
                        </div>
                      </div>
                      <div className="flex gap-2 rounded-xl border border-border bg-surface-raised/40 p-3">
                        <MapPin size={15} className="mt-0.5 shrink-0 text-gold" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Delivery</p>
                          <p className="mt-1 break-words text-sm text-white">{request.dropoffAddress}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-surface-raised/40 p-3">
                      <CalendarDays size={15} className="shrink-0 text-gold" />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Pickup time</p>
                        <p className="mt-0.5 text-sm text-white">{formatDateTime(request.pickupAt, 'Not given (ask the customer to send a new request)')}</p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-border bg-surface-raised/40 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Parcel description</p>
                      <p className="mt-1 break-words text-sm leading-5 text-gray-200">{request.goodsDescription}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <CourierPricing key={`${request.id}-${request.priceKobo ?? 'none'}`} request={request} />
                    <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                      <div className="flex items-center gap-2">
                        <UserRound size={15} className="text-gold" />
                        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Requested by</p>
                      </div>
                      {request.requestedBy ? (
                        <>
                          <p className="mt-2 font-semibold text-white">{request.requestedBy.name}</p>
                          <p className="mt-1 break-all text-xs text-gray-500">{request.requestedBy.email}</p>
                          {request.requestedBy.phone && (
                            <a href={`tel:${request.requestedBy.phone}`} className="mt-2 inline-flex items-center gap-1.5 text-xs text-gray-300 hover:text-gold">
                              <Phone size={12} /> {request.requestedBy.phone}
                            </a>
                          )}
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-gray-500">Customer account unavailable</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Recipient</p>
                      <p className="mt-2 font-semibold text-white">{request.recipientName}</p>
                      <a href={`tel:${request.recipientPhone}`} className="mt-1 inline-flex items-center gap-1.5 text-sm text-gray-300 hover:text-gold">
                        <Phone size={13} /> {request.recipientPhone}
                      </a>
                    </div>
                    <p className="flex items-center gap-2 text-xs text-gray-500">
                      <Clock3 size={13} className="text-gold" /> Received {formatDateTime(request.createdAt, 'Date unavailable')}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-5 py-4 sm:px-6">
            <span className="text-xs text-gray-500">Page {page} of {data.totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((value) => value - 1)}
                disabled={page <= 1}
                aria-label="Previous courier requests page"
                className="rounded-lg border border-border p-2 text-gray-300 hover:border-gold/40 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setPage((value) => value + 1)}
                disabled={page >= data.totalPages}
                aria-label="Next courier requests page"
                className="rounded-lg border border-border p-2 text-gray-300 hover:border-gold/40 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

const bar = 'animate-pulse rounded bg-surface-raised';
const box = 'rounded-xl border border-border bg-surface-raised/40 p-3';

/** Loading rows laid out like a courier request: addresses and parcel, then price and customer. */
function RequestsSkeleton() {
  return (
    <ul role="status" aria-label="Loading courier requests" className="divide-y divide-border">
      {[0, 1].map((i) => (
        <li key={i} className="p-5 sm:p-6">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className={`h-4 w-36 ${bar}`} />
                <div className="h-6 w-20 animate-pulse rounded-full bg-surface-raised" />
                <div className="h-6 w-24 animate-pulse rounded-full bg-surface-raised" />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[0, 1].map((j) => (
                  <div key={j} className={`${box} space-y-2`}>
                    <div className={`h-2.5 w-14 ${bar}`} />
                    <div className={`h-3.5 w-4/5 ${bar}`} />
                  </div>
                ))}
              </div>
              <div className={`mt-3 ${box} space-y-2`}>
                <div className={`h-2.5 w-28 ${bar}`} />
                <div className={`h-3.5 w-2/3 ${bar}`} />
              </div>
            </div>
            <div className="space-y-3">
              <div className="space-y-3 rounded-xl border border-gold/20 bg-gold/5 p-4">
                <div className={`h-2.5 w-28 ${bar}`} />
                <div className="flex gap-2">
                  <div className="h-9 flex-1 animate-pulse rounded-lg bg-surface-raised" />
                  <div className="h-9 w-20 animate-pulse rounded-lg bg-surface-raised" />
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-border bg-surface-raised/40 p-4">
                <div className={`h-2.5 w-24 ${bar}`} />
                <div className={`h-3.5 w-32 ${bar}`} />
                <div className={`h-2.5 w-40 ${bar}`} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
