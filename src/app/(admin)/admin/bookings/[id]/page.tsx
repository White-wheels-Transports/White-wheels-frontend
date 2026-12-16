'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock3,
  FileClock,
  Mail,
  MapPin,
  Package,
  Phone,
  ReceiptText,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { BookingActions } from '@/components/admin/BookingActions';
import { DocumentsCard } from '@/components/booking/DocumentsCard';
import { AssignmentPanel } from '@/components/admin/AssignmentPanel';
import { JobSheetActions } from '@/components/admin/JobSheetActions';
import { CardSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { getAdminBooking } from '@/lib/api/bookings';
import { DraftIssues } from '@/components/booking/DraftIssues';
import { extractApiError } from '@/lib/api/client';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { fleetLabel } from '@/lib/fleet';
import { PARCEL_SIZE_LABEL, tripTypeLabel } from '@/types/booking';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';
import { bookingStatusLabel, humanize, paymentStatusLabel, titleCase } from '@/lib/status';


function SectionTitle({
  icon: Icon,
  title,
  detail,
}: {
  icon: typeof Users;
  title: string;
  detail?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold">
        <Icon size={18} />
      </span>
      <div>
        <h2 className="font-bold text-white">{title}</h2>
        {detail && <p className="mt-0.5 text-xs text-gray-500">{detail}</p>}
      </div>
    </div>
  );
}

export default function AdminBookingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const query = useQuery({
    queryKey: ['admin-booking', id],
    queryFn: () => getAdminBooking(id),
    enabled: Boolean(id),
  });

  if (query.isPending) {
    return (
      <div role="status" aria-label="Loading booking" className="mx-auto max-w-7xl space-y-6">
        <Link href="/admin/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 transition-colors hover:text-gold">
          <ArrowLeft size={16} /> All booking requests
        </Link>
        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Booking record</p>
            <div className="mt-3 flex items-center gap-3">
              <Skeleton className="h-8 w-56 rounded-lg" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <Skeleton variant="text" className="mt-3 w-64 max-w-full" />
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised/60 px-5 py-4 sm:min-w-56">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Payment status</p>
            <Skeleton variant="text" className="mt-3 h-5 w-28" />
            <Skeleton variant="text" className="mt-2 h-3 w-24" />
          </div>
        </section>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="space-y-5">
            <CardSkeleton rows={4} />
            <CardSkeleton rows={2} />
            <CardSkeleton rows={5} />
          </div>
          <div className="space-y-5">
            <CardSkeleton rows={6} />
            <CardSkeleton rows={3} />
            <CardSkeleton rows={2} />
          </div>
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface px-6 py-14 text-center">
        <ShieldAlert size={28} className="mx-auto text-orange-300" />
        <h1 className="mt-4 text-xl font-bold text-white">Booking details unavailable</h1>
        <p className="mt-2 text-sm text-gray-400">
          {query.isError ? extractApiError(query.error) : 'This booking could not be found.'}
        </p>
        <Link href="/admin/bookings" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-gold hover:underline">
          <ArrowLeft size={15} /> Back to requests
        </Link>
      </div>
    );
  }

  const { booking, quote, payments, refunds, auditTrail } = query.data;
  const isCourier = booking.type === 'courier';
  const seatCount = booking.vehicles?.length
    ? booking.vehicles.reduce((n, v) => n + (v.quantity ?? 0) * v.seatCapacity, 0)
    : (booking.quantity ?? 0) * (booking.vehicleType?.seatCapacity ?? 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link href="/admin/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 transition-colors hover:text-gold">
        <ArrowLeft size={16} /> All booking requests
      </Link>

      <section className="relative isolate overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="pointer-events-none absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Booking record</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">{booking.reference}</h1>
              <BookingStatusPill status={booking.status} courier={isCourier} />
            </div>
            <p className="mt-2 text-sm text-gray-400">
              Received {formatDateTime(booking.createdAt)} · {isCourier ? 'Courier order' : 'Ride request'}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised/60 px-5 py-4 sm:min-w-56">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Payment status</p>
            <p className="mt-2 text-lg font-bold text-white">{paymentStatusLabel(booking.paymentStatus)}</p>
            <p className="mt-1 text-xs text-gray-500">
              {booking.totalAmount > 0 ? `${formatCurrency(booking.amountPaid / 100)} paid` : 'No quote yet'}
              {booking.balanceDue > 0 ? ` · ${formatCurrency(booking.balanceDue / 100)} due` : ''}
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="space-y-5">
          {isCourier ? (
            <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
              <SectionTitle icon={Package} title="Parcel delivery" detail="What the driver collects, where it goes and who receives it" />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface-raised/40 p-4 sm:col-span-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Route</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="flex gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">Pickup</p>
                        <p className="mt-1 break-words text-sm font-medium text-white">{booking.pickupLocation || 'Address not provided'}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-gold" />
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">Delivery</p>
                        <p className="mt-1 break-words text-sm font-medium text-white">{booking.dropoffLocation || 'Address not provided'}</p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                  <div className="flex items-center gap-2 text-gold"><CalendarDays size={15} /><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Pickup time</p></div>
                  <p className="mt-3 text-sm font-semibold text-white">{formatDateTime(booking.pickupDate)}</p>
                </div>
                <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                  <div className="flex items-center gap-2 text-gold"><Package size={15} /><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Parcel</p></div>
                  <p className="mt-3 break-words text-sm font-semibold text-white">{booking.courier?.goodsDescription ?? 'Not provided'}</p>
                  {booking.courier && <p className="mt-1 text-xs text-gray-500">{PARCEL_SIZE_LABEL[booking.courier.sizeCategory] ?? booking.courier.sizeCategory} parcel</p>}
                </div>
                {booking.courier && (
                  <div className="rounded-xl border border-border bg-surface-raised/40 p-4 sm:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Receiver</p>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                      <span className="font-semibold text-white">{booking.courier.recipientName}</span>
                      <a href={`tel:${booking.courier.recipientPhone}`} className="inline-flex items-center gap-2 text-gray-400 hover:text-gold"><Phone size={14} /> {booking.courier.recipientPhone}</a>
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-4"><JobSheetActions booking={booking} /></div>
            </section>
          ) : (
            <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
              <SectionTitle icon={MapPin} title="Trip requirements" detail="Route, passenger count, schedule and requested fleet" />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface-raised/40 p-4 sm:col-span-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Route</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="flex gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">Pickup · {booking.originState ? titleCase(booking.originState) : 'State not set'}</p>
                        <p className="mt-1 break-words text-sm font-medium text-white">{booking.pickupLocation || 'Address not provided'}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-gold" />
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">Destination · {booking.destinationState ? titleCase(booking.destinationState) : 'State not set'}</p>
                        <p className="mt-1 break-words text-sm font-medium text-white">{booking.dropoffLocation || 'Address not provided'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                  <div className="flex items-center gap-2 text-gold"><CalendarDays size={15} /><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Schedule</p></div>
                  <p className="mt-3 text-sm font-semibold text-white">{formatDateTime(booking.pickupDate)}</p>
                  {booking.returnDate && <p className="mt-1 text-xs text-gray-500">Return: {formatDateTime(booking.returnDate)}</p>}
                  <p className="mt-2 text-xs text-gray-500">{tripTypeLabel(booking.tripType)}</p>
                </div>
                <div className="rounded-xl border border-border bg-surface-raised/40 p-4">
                  <div className="flex items-center gap-2 text-gold"><Car size={15} /><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Requested fleet</p></div>
                  {booking.vehicles && booking.vehicles.length > 1 ? (
                    <ul className="mt-3 space-y-1 text-sm font-semibold text-white">
                      {booking.vehicles.map((v) => <li key={v.vehicleTypeId}>{v.quantity} × {v.name} <span className="font-normal text-gray-500">({v.seatCapacity} seats each)</span></li>)}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm font-semibold text-white">
                      {fleetLabel(booking.vehicles, booking.vehicleType?.name || 'Vehicle not selected')}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    {booking.groupSize ?? '—'} passengers
                    {seatCount > 0 ? ` · ${seatCount} seats requested` : ''}
                  </p>
                  <p className={`mt-2 inline-flex items-center gap-1 text-xs ${booking.passengerCountConfirmed ? 'text-emerald-300' : 'text-orange-300'}`}>
                    <CheckCircle2 size={13} />
                    {booking.passengerCountConfirmed ? 'Passenger count confirmed' : 'Passenger count needs confirmation'}
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <SectionTitle icon={Users} title={isCourier ? 'Customer' : 'Customer & passengers'} detail="Contact details for coordination" />
            <div className="mt-5 rounded-xl border border-border bg-surface-raised/40 p-4">
              <p className="font-semibold text-white">{booking.customer.name || 'Customer name unavailable'}</p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-400">
                {booking.customer.phone && (
                  <a href={`tel:${booking.customer.phone}`} className="inline-flex items-center gap-2 hover:text-gold">
                    <Phone size={14} /> {booking.customer.phone}
                  </a>
                )}
                {booking.customer.email && (
                  <a href={`mailto:${booking.customer.email}`} className="inline-flex items-center gap-2 hover:text-gold">
                    <Mail size={14} /> {booking.customer.email}
                  </a>
                )}
              </div>
            </div>

            {!isCourier && <div className="mt-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Passenger list</h3>
                <span className="text-xs text-gray-500">{booking.participants.length} details provided</span>
              </div>
              {booking.participants.length ? (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {booking.participants.map((participant, index) => (
                    <li key={participant.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <span className="text-sm font-medium text-white">{index + 1}. {participant.fullName}</span>
                      <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                        {participant.phone && <span>{participant.phone}</span>}
                        {participant.email && <span>{participant.email}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-gray-500">
                  Individual passenger details haven&apos;t been added. Group size requested: {booking.groupSize ?? 'not set'}.
                </p>
              )}
            </div>}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <SectionTitle icon={FileClock} title="Status & activity" detail="Changes and audit events for this request" />
            <ol className="mt-5 space-y-4">
              {booking.statusHistory.map((event, index) => (
                <li key={`${event.to}-${event.at}-${index}`} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold/10 text-gold">
                    <Clock3 size={14} />
                  </span>
                  <div className="min-w-0 flex-1 border-b border-border pb-3">
                    <p className="text-sm font-medium text-white">
                      {event.from ? `${bookingStatusLabel(event.from)} → ` : ''}{bookingStatusLabel(event.to)}
                    </p>
                    {event.reason && <p className="mt-1 text-xs text-gray-400">{event.reason}</p>}
                    <p className="mt-1 text-xs text-gray-500">{formatDateTime(event.at)}</p>
                  </div>
                </li>
              ))}
              {auditTrail.filter((event) => event.event !== 'bookings.status_changed').map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-raised text-gray-400">
                    <FileClock size={14} />
                  </span>
                  <div className="min-w-0 flex-1 border-b border-border pb-3">
                    <p className="break-words text-sm text-gray-200" title={event.event}>{event.sentence ?? humanize(event.event.replace('.', ' · '))}</p>
                    <p className="mt-1 text-xs text-gray-500">{formatDateTime(event.createdAt)}</p>
                  </div>
                </li>
              ))}
              {!booking.statusHistory.length && !auditTrail.length && (
                <li className="text-sm text-gray-500">No activity recorded yet.</li>
              )}
            </ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <SectionTitle icon={ReceiptText} title="Quote & payment" detail="Amounts in NGN" />
            {quote ? (
              <>
                <ul className="mt-5 divide-y divide-border">
                  {quote.lineItems.map((item, index) => (
                    <li key={`${item.code}-${index}`} className="flex justify-between gap-3 py-3">
                      <span className="min-w-0 text-sm text-gray-400">{item.label}</span>
                      <span className="shrink-0 text-sm font-medium text-white">{formatCurrency(item.amountKobo / 100)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-2 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between text-gray-400"><span>Subtotal</span><span>{formatCurrency(quote.subtotalKobo / 100)}</span></div>
                  {quote.adjustmentsKobo !== 0 && <div className="flex justify-between text-gray-400"><span>Adjustments</span><span>{formatCurrency(quote.adjustmentsKobo / 100)}</span></div>}
                  {quote.serviceFeeKobo > 0 && <div className="flex justify-between text-gray-400"><span>Service fee</span><span>{formatCurrency(quote.serviceFeeKobo / 100)}</span></div>}
                  {quote.taxKobo > 0 && <div className="flex justify-between text-gray-400"><span>Tax</span><span>{formatCurrency(quote.taxKobo / 100)}</span></div>}
                  <div className="flex justify-between border-t border-border pt-3 font-bold text-white">
                    <span>Total</span><span>{formatCurrency(quote.totalKobo / 100)}</span>
                  </div>
                </div>
                <div className="mt-4 rounded-xl border border-border bg-surface-raised/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Internal margin</p>
                    {quote.belowTargetMargin && <span className="rounded-full bg-orange-400/10 px-2 py-1 text-[10px] font-semibold text-orange-300">Review</span>}
                  </div>
                  <p className="mt-2 text-lg font-bold text-white">{quote.marginPercent.toFixed(1)}%</p>
                  <p className="mt-1 text-xs text-gray-500">Estimated cost: {formatCurrency(quote.internalCost.totalKobo / 100)}</p>
                </div>
              </>
            ) : isCourier ? (
              <div className="mt-5 flex items-center justify-between rounded-xl border border-border bg-surface-raised/40 p-4">
                <div>
                  <p className="text-sm font-medium text-white">Delivery price</p>
                  <p className="mt-1 text-xs text-gray-500">Set by staff on the courier request</p>
                </div>
                <p className="text-lg font-bold text-white">{formatCurrency(booking.totalAmount / 100)}</p>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-border p-4">
                <p className="text-sm font-medium text-white">No quote available yet</p>
                <p className="mt-1 text-xs leading-5 text-gray-500">
                  The request is still a draft or needs missing route and schedule details before pricing.
                </p>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-surface-raised/40 p-3">
                <p className="text-xs text-gray-500">Paid</p>
                <p className="mt-1 text-sm font-bold text-emerald-300">{formatCurrency(booking.amountPaid / 100)}</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-raised/40 p-3">
                <p className="text-xs text-gray-500">Balance due</p>
                <p className="mt-1 text-sm font-bold text-white">{formatCurrency(booking.balanceDue / 100)}</p>
              </div>
            </div>
          </section>

          <AssignmentPanel bookingId={id} status={booking.status} lines={booking.vehicles ?? []} courier={isCourier} />

          <DocumentsCard bookingId={id} asStaff />

          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <SectionTitle icon={ReceiptText} title="Payment history" detail={`${payments.length} payment records`} />
            {payments.length ? (
              <ul className="mt-4 divide-y divide-border">
                {payments.map((payment) => (
                  <li key={payment.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{payment.reference}</p>
                        <p className="mt-1 text-xs capitalize text-gray-500">{payment.type.replaceAll('_', ' ')} · {payment.offline?.method || payment.provider}</p>
                        {payment.failureReason && <p className="mt-1 text-xs text-red-300">{payment.failureReason}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-white">{formatCurrency(payment.amountKobo / 100)}</p>
                        <p className="mt-1 text-xs capitalize text-gray-500">{payment.status.replaceAll('_', ' ')}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-gray-500">No payments recorded.</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <SectionTitle icon={Package} title="Refunds" detail={`${refunds.length} refund records`} />
            {refunds.length ? (
              <ul className="mt-4 divide-y divide-border">
                {refunds.map((refund) => (
                  <li key={refund.id} className="py-3">
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">{refund.reference}</p>
                        <p className="mt-1 text-xs capitalize text-gray-500">{refund.basis.replaceAll('_', ' ')} · {refund.status.replaceAll('_', ' ')}</p>
                        <p className="mt-1 text-xs text-gray-400">{refund.reason}</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-white">{formatCurrency(refund.amountKobo / 100)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-gray-500">No refunds recorded.</p>
            )}
          </section>
        </aside>
      </div>
      {query.data.issues && query.data.issues.length > 0 && (
        <DraftIssues
          issues={query.data.issues}
          onFix={() => document.getElementById('booking-actions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        />
      )}
      <div id="booking-actions" className="scroll-mt-24">
        <BookingActions detail={query.data} />
      </div>
    </div>
  );
}
