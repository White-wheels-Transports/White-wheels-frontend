'use client';

import { CardSkeleton, RowsSkeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  UserRound,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getBooking, quoteBooking, rebookBooking, updateBooking } from '@/lib/api/bookings';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { StateSelect } from '@/components/ui/StateSelect';
import { cancelBooking } from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import {
  getPaymentOptions,
  listBookingPayments,
  previewBookingRefund,
  reopenBooking,
  startBookingPayment,
  verifyPayment,
  type PaymentChannel,
} from '@/lib/api/payments';
import type { PayChoice } from '@/components/booking/PayPanel';
import { listStates } from '@/lib/api/pricing';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { fleetLabel } from '@/lib/fleet';
import { needsReturnDate, PARCEL_SIZE_LABEL } from '@/types/booking';
import { NextStep } from '@/components/booking/NextStep';
import { DocumentsCard } from '@/components/booking/DocumentsCard';
import { BookingChatCard } from '@/components/booking/BookingChatCard';
import { DriverCard, useBookingDriver } from '@/components/booking/DriverCard';
import { DraftIssues } from '@/components/booking/DraftIssues';
import { FleetPicker, isFleetValid } from '@/components/booking/FleetPicker';
import { fleetLines, selectionFromVehicles, toVehiclesInput, type FleetSelection } from '@/lib/fleet';
import { listVehicleTypes } from '@/lib/api/vehicle-types';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';

function localDateTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return adjusted.toISOString().slice(0, 16);
}


export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const id = typeof params.id === 'string' ? params.id : '';
  const [form, setForm] = useState({
    pickupLocation: '',
    dropoffLocation: '',
    originState: '',
    destinationState: '',
    pickupDate: '',
    returnDate: '',
    groupSize: '',
  });
  const [showRefund, setShowRefund] = useState(false);
  // Straight from checkout (?chat=1): open the booking's chat as soon as it's handed over.
  const [fromCheckout, setFromCheckout] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('chat') !== '1') return;
    setFromCheckout(true);
    router.replace(`/bookings/${id}`, { scroll: false });
  }, [id, router]);
  const bookingQuery = useQuery({
    queryKey: ['customer-booking', id],
    queryFn: () => getBooking(id),
    enabled: Boolean(id),
  });
  const paymentsQuery = useQuery({
    queryKey: ['booking-payments', id],
    queryFn: () => listBookingPayments(id),
    enabled: Boolean(id),
  });
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });
  const booking = bookingQuery.data;
  // Card / transfer / USSD: only methods with a working provider are offered.
  const payOptions = useQuery({
    queryKey: ['payment-options'],
    queryFn: getPaymentOptions,
    enabled: ['draft', 'pending_payment', 'partially_paid'].includes(booking?.status ?? ''),
    staleTime: 60_000,
  });
  // Only active types are listed, so anything switched off drops out of the picker.
  const vehicleTypes = useQuery({
    queryKey: ['vehicle-types', 'public'],
    queryFn: listVehicleTypes,
    enabled: booking?.status === 'draft',
  });
  const driver = useBookingDriver(id, booking?.status ?? '');
  const [fleet, setFleet] = useState<FleetSelection>({});
  useEffect(() => {
    if (booking?.vehicles) setFleet(selectionFromVehicles(booking.vehicles));
  }, [booking?.vehicles]);

  useEffect(() => {
    if (!booking) return;
    setForm({
      pickupLocation: booking.pickupLocation ?? '',
      dropoffLocation: booking.dropoffLocation ?? '',
      originState: booking.originState ?? '',
      destinationState: booking.destinationState ?? '',
      pickupDate: localDateTime(booking.pickupDate),
      returnDate: localDateTime(booking.returnDate),
      groupSize: booking.groupSize ? String(booking.groupSize) : '',
    });
  }, [booking]);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['customer-booking', id] });
    void client.invalidateQueries({ queryKey: ['booking-payments', id] });
    void client.invalidateQueries({ queryKey: ['bookings'] });
  };
  const update = useMutation({
    mutationFn: () => {
      if (!form.pickupDate) throw new Error('Choose a pickup date and time');
      if (needsReturnDate(booking?.tripType) && !form.returnDate) {
        throw new Error('Choose a return date and time');
      }
      return updateBooking(id, {
        pickupLocation: form.pickupLocation.trim(),
        dropoffLocation: form.dropoffLocation.trim(),
        originState: form.originState,
        destinationState: form.destinationState,
        pickupDate: new Date(form.pickupDate).toISOString(),
        ...(form.returnDate ? { returnDate: new Date(form.returnDate).toISOString() } : { returnDate: null }),
        groupSize: Number(form.groupSize),
        passengerCountConfirmed: true,
      });
    },
    onSuccess: () => { toast.success('Draft updated'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const saveVehicles = useMutation({
    mutationFn: () => {
      const lines = fleetLines(fleet, vehicleTypes.data);
      if (!lines.length) throw new Error('Choose at least one vehicle');
      return updateBooking(id, { vehicles: toVehiclesInput(lines) });
    },
    onSuccess: () => { toast.success('Vehicles updated'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const scrollToSection = (sectionId: string) =>
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const quote = useMutation({
    mutationFn: () => quoteBooking(id),
    onSuccess: () => { toast.success('Quote is ready'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const payment = useMutation({
    mutationFn: ({ option, channel }: { option: PayChoice; channel: PaymentChannel }) =>
      startBookingPayment(id, option, channel),
    onSuccess: (result) => {
      refresh();
      if (result.payment.authorizationUrl) {
        // Paystack / Monnify checkout. They send the customer back to
        // /bookings/payment-complete, which verifies the payment.
        window.location.assign(result.payment.authorizationUrl);
      } else {
        toast.success('Payment status updated');
      }
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const cancel = useMutation({
    mutationFn: () => cancelBooking(id, 'Cancelled by customer'),
    onSuccess: () => { toast.success('Booking cancelled'); setShowRefund(false); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const preview = useMutation({
    mutationFn: () => previewBookingRefund(id),
    onSuccess: () => setShowRefund(true),
    onError: (error) => toast.error(extractApiError(error)),
  });
  const reopen = useMutation({
    mutationFn: () => reopenBooking(id),
    onSuccess: () => { toast.success('Booking reopened as a draft'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const rebook = useMutation({
    mutationFn: () => rebookBooking(id),
    onSuccess: (newBooking) => {
      toast.success('New draft created. Confirm the details and current price.');
      void client.invalidateQueries({ queryKey: ['bookings'] });
      router.push(`/bookings/${newBooking.id}`);
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const verify = useMutation({
    mutationFn: verifyPayment,
    onSuccess: () => { toast.success('Payment status checked with provider'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });

  if (bookingQuery.isPending) {
    return <BookingSkeleton />;
  }
  if (bookingQuery.isError || !booking) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface px-6 py-14 text-center">
        <ShieldAlert size={28} className="mx-auto text-orange-300" />
        <h1 className="mt-4 text-xl font-bold text-white">Booking details unavailable</h1>
        <p className="mt-2 text-sm text-gray-400">{bookingQuery.isError ? extractApiError(bookingQuery.error) : 'This booking could not be found.'}</p>
        <Link href="/bookings" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-gold"><ArrowLeft size={15} /> My bookings</Link>
      </div>
    );
  }

  const isDraft = booking.status === 'draft';
  // Courier orders are priced by our team: no quote, no vehicle choice.
  const isCourier = booking.type === 'courier';
  const noun = isCourier ? 'courier order' : 'booking';
  const mayCancel = ['draft', 'pending_payment', 'partially_paid', 'confirmed'].includes(booking.status);
  // Same rule as the API: deposits need the pickup far enough away.
  const depositAllowed =
    booking.amountPaid === 0 &&
    Boolean(booking.pickupDate) &&
    new Date(booking.pickupDate!).getTime() - Date.now() >
      (payOptions.data?.balanceDueHoursBeforePickup ?? Infinity) * 3_600_000;
  // Tell the customer why half payment is off for this booking instead of hiding it.
  const depositNote =
    booking.amountPaid > 0
      ? null
      : !booking.pickupDate
        ? 'Available once your pickup date is set'
        : depositAllowed
          ? null
          : `Pickup is within ${payOptions.data?.balanceDueHoursBeforePickup ?? 48} hours, so this ${noun} is paid in full`;
  const stateLabel = (slug?: string | null) => states.data?.find((item) => item.slug === slug)?.name ?? slug ?? 'Not set';

  const parcel = booking.courier;
  const tripCard = isCourier ? (
    <article id="draft-trip" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><Package size={18} /></span>
        <div><h2 className="font-bold text-white">Parcel delivery</h2><p className="mt-1 text-xs text-gray-500">What we collect, where it goes and who receives it</p></div>
      </div>
      <div className="mt-5 space-y-3">
        <p className="flex gap-2 text-sm text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" />Pickup · {booking.pickupLocation || 'Not provided'}</p>
        <p className="flex gap-2 text-sm text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-gold" />Delivery · {booking.dropoffLocation || 'Not provided'}</p>
        <p className="flex gap-2 text-sm text-gray-300"><CalendarDays size={15} className="shrink-0 text-gold" />Pickup {formatDateTime(booking.pickupDate, 'time to be confirmed')}</p>
      </div>
      {parcel && (
        <dl className="mt-5 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-gray-500">Parcel</dt>
            <dd className="mt-0.5 text-white">{parcel.goodsDescription} <span className="text-gray-400">· {PARCEL_SIZE_LABEL[parcel.sizeCategory] ?? parcel.sizeCategory}</span></dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Receiver</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 text-white"><UserRound size={14} className="shrink-0 text-gold" />{parcel.recipientName}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Receiver&apos;s phone</dt>
            <dd className="mt-0.5"><a href={`tel:${parcel.recipientPhone}`} className="inline-flex items-center gap-1.5 text-gold hover:underline"><Phone size={14} className="shrink-0" />{parcel.recipientPhone}</a></dd>
          </div>
        </dl>
      )}
    </article>
  ) : (
    <article id="draft-trip" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><MapPin size={18} /></span>
        <div><h2 className="font-bold text-white">Trip requirements</h2><p className="mt-1 text-xs text-gray-500">Pickup, destination and travel schedule</p></div>
      </div>
      {isDraft ? (
        <form onSubmit={(event) => { event.preventDefault(); update.mutate(); }} className="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-gray-400">Pickup state<StateSelect required value={form.originState} onChange={(originState) => setForm((value) => ({ ...value, originState }))} options={states.data?.filter((item) => item.canBeOrigin) ?? []} placeholder="Select state" ariaLabel="Pickup state" disabled={states.isPending} className="mt-1.5 rounded-lg bg-surface-raised" /></label>
          <label className="text-xs text-gray-400 lg:col-span-3">Pickup address<input required minLength={3} maxLength={300} value={form.pickupLocation} onChange={(event) => setForm((value) => ({ ...value, pickupLocation: event.target.value }))} className="mt-1.5 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2.5 text-sm text-white" /></label>
          <label className="text-xs text-gray-400">Destination state<StateSelect required value={form.destinationState} onChange={(destinationState) => setForm((value) => ({ ...value, destinationState }))} options={states.data ?? []} placeholder="Select state" ariaLabel="Destination state" disabled={states.isPending} className="mt-1.5 rounded-lg bg-surface-raised" /></label>
          <label className="text-xs text-gray-400 lg:col-span-3">Destination address<input required minLength={3} maxLength={300} value={form.dropoffLocation} onChange={(event) => setForm((value) => ({ ...value, dropoffLocation: event.target.value }))} className="mt-1.5 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2.5 text-sm text-white" /></label>
          <div className="sm:col-span-2"><DateTimePicker label="Pickup date and time" value={form.pickupDate} onChange={(value) => setForm((formValue) => ({ ...formValue, pickupDate: value ?? '' }))} /></div>
          {needsReturnDate(booking.tripType) && <div className="sm:col-span-2"><DateTimePicker label="Return date and time" value={form.returnDate} minValue={form.pickupDate} onChange={(value) => setForm((formValue) => ({ ...formValue, returnDate: value ?? '' }))} /></div>}
          <label className="text-xs text-gray-400">Passenger count<input required type="text" inputMode="numeric" pattern="[0-9]*" value={form.groupSize} onChange={(event) => setForm((value) => ({ ...value, groupSize: event.target.value.replace(/\D/g, '') }))} className="mt-1.5 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2.5 text-sm text-white" /></label>
          <div className="flex items-end"><button type="submit" disabled={update.isPending} className="w-full rounded-lg border border-gold/30 px-4 py-2.5 text-sm font-semibold text-gold disabled:opacity-50">{update.isPending ? 'Saving…' : 'Save draft details'}</button></div>
        </form>
      ) : (
        <div className="mt-5 space-y-3">
          <p className="flex gap-2 text-sm text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" />{stateLabel(booking.originState)} · {booking.pickupLocation || 'Pickup not provided'}</p>
          <p className="flex gap-2 text-sm text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-gold" />{stateLabel(booking.destinationState)} · {booking.dropoffLocation || 'Destination not provided'}</p>
          <p className="flex gap-2 text-sm text-gray-300"><CalendarDays size={15} className="text-gold" />{formatDateTime(booking.pickupDate)}{booking.returnDate ? ` · Return ${formatDateTime(booking.returnDate)}` : ''}</p>
          <p className="flex gap-2 text-sm text-gray-300"><Users size={15} className="text-gold" />{booking.groupSize ?? '—'} passengers · {fleetLabel(booking.vehicles, booking.vehicleType?.name ?? 'Vehicle pending')}</p>
        </div>
      )}
    </article>
  );
  const vehiclesCard = (
    <article id="draft-vehicles" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="font-bold text-white">Vehicles</h2>
      <p className="mt-1 text-xs text-gray-500">Change the mix any time before paying. Only vehicles available now are listed.</p>
      <div className="mt-4">
        <FleetPicker compact types={vehicleTypes.data ?? []} value={fleet} onChange={setFleet} groupSize={booking.groupSize ?? 0} />
      </div>
      <button
        type="button"
        onClick={() => saveVehicles.mutate()}
        disabled={saveVehicles.isPending || !isFleetValid(vehicleTypes.data ?? [], fleet, booking.groupSize ?? 0)}
        className="mt-4 w-full rounded-xl bg-gold px-4 py-3 text-sm font-bold text-black transition-transform active:scale-[0.98] disabled:opacity-40 sm:w-auto"
      >
        {saveVehicles.isPending ? 'Saving…' : 'Save vehicles'}
      </button>
    </article>
  );
  // Price breakdown only: getting the price and paying both live in the card at the top.
  const priceCard = (
    <article className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div><h2 className="font-bold text-white">{isCourier ? 'Price' : 'Price breakdown'}</h2><p className="mt-1 text-xs text-gray-500">{isCourier ? 'Set by our team for this delivery' : 'What makes up your price'}</p></div>
      {booking.quote ? (
        <>
          <ul className="mt-4 divide-y divide-border">{booking.quote.lineItems.map((item, index) => <li key={`${item.code}-${index}`} className="flex justify-between gap-3 py-3 text-sm"><span className="text-gray-400">{item.label}</span><span className="font-semibold text-white">{formatCurrency(item.amountKobo / 100)}</span></li>)}</ul>
          <div className="flex justify-between border-t border-border pt-4 font-bold text-white"><span>Total</span><span>{formatCurrency(booking.quote.totalKobo / 100)}</span></div>
          {booking.quote.lockedUntil && (isDraft || booking.status === 'pending_payment') && <p className="mt-2 text-xs text-gray-500">Price held until {formatDateTime(booking.quote.lockedUntil)}</p>}
        </>
      ) : isCourier ? (
        <div className="mt-4 flex justify-between border-t border-border pt-4 font-bold text-white"><span>Delivery</span><span>{formatCurrency(booking.totalAmount / 100)}</span></div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-gray-500">{isDraft ? 'Your price shows here once you tap “Get my price” above. It checks availability too.' : 'No price is attached to this booking.'}</div>
      )}
    </article>
  );
  const paymentsCard = (
    <article className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <div><h2 className="font-bold text-white">Payments & refunds</h2><p className="mt-1 text-xs text-gray-500">Verified provider transactions</p></div>
        <button type="button" onClick={() => void paymentsQuery.refetch()} aria-label="Refresh payments" className="text-gray-500 hover:text-gold"><RefreshCw size={15} /></button>
      </div>
      {paymentsQuery.isPending ? <RowsSkeleton rows={2} className="mt-3" /> : paymentsQuery.isError ? (
        <p className="mt-4 text-sm text-red-200">Payments couldn&apos;t be loaded: {extractApiError(paymentsQuery.error)}</p>
      ) : paymentsQuery.data.payments.length ? (
        <ul className="mt-3 divide-y divide-border">
          {paymentsQuery.data.payments.map((item) => (
            <li key={item.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{item.reference}</p>
                  <p className="mt-1 text-xs capitalize text-gray-500">{item.type} · {item.channel ?? item.provider} · {item.status}</p>
                  {item.failureReason && <p className="mt-1 text-xs text-red-300">{item.failureReason}</p>}
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-white">{formatCurrency(item.amountKobo / 100)}</p>
                  {item.status === 'pending' && <button type="button" onClick={() => verify.mutate(item.reference)} disabled={verify.isPending} className="mt-1 text-[11px] font-semibold text-gold">Verify status</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-gray-500">No payment attempts yet.</p>}
      {paymentsQuery.data?.refunds.map((refund) => (
        <div key={refund.id} className="mt-3 flex justify-between rounded-lg border border-border px-3 py-2 text-xs">
          <span className="text-gray-400">Refund · {refund.status}</span><span className="font-semibold text-white">{formatCurrency(refund.amountKobo / 100)}</span>
        </div>
      ))}
    </article>
  );
  const manageCard = (
    <article className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="font-bold text-white">Manage this {noun}</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {booking.status === 'pending_payment' && !isCourier && <button type="button" onClick={() => reopen.mutate()} disabled={reopen.isPending} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white"><RotateCcw size={13} /> Reopen draft</button>}
        {booking.status !== 'draft' && !isCourier && <button type="button" onClick={() => rebook.mutate()} disabled={rebook.isPending} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white"><ExternalLink size={13} /> Book this trip again</button>}
        {mayCancel && <button type="button" onClick={() => { setShowRefund(false); preview.mutate(); }} disabled={preview.isPending} className="rounded-lg border border-red-400/20 px-3 py-2 text-xs font-semibold text-red-200">{preview.isPending ? 'Checking refund…' : `Cancel ${noun}`}</button>}
      </div>
      {showRefund && preview.data && (
        <div className="mt-4 rounded-xl border border-orange-300/20 bg-orange-300/5 p-4">
          <p className="text-sm font-semibold text-white">Cancellation refund preview</p>
          <p className="mt-2 text-sm text-gray-300">{preview.data.refundPercent}% of amount paid · estimated refund {formatCurrency(preview.data.refundKobo / 100)}</p>
          {preview.data.nonRefundableKobo > 0 && <p className="mt-1 text-xs text-gray-500">Non-refundable: {formatCurrency(preview.data.nonRefundableKobo / 100)}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="rounded-lg bg-red-500 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{cancel.isPending ? 'Cancelling…' : 'Confirm cancellation'}</button>
            <button type="button" onClick={() => setShowRefund(false)} className="rounded-lg border border-border px-3 py-2 text-xs text-gray-300">Keep {noun}</button>
          </div>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-gray-500">If you cancel, we show the refund you would get before anything changes. If you have an active payment window, finish or reopen that checkout before requesting changes.</p>
    </article>
  );
  // A fresh draft has no payments yet; the empty card only adds noise.
  const showPayments = !isDraft || paymentsQuery.isError || (paymentsQuery.data?.payments.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-gold"><ArrowLeft size={16} /> My bookings</Link>
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{isCourier ? 'Courier order' : 'Booking details'}</p>
          <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">{booking.reference}</h1>
          <p className="mt-2 text-sm text-gray-400">Created {formatDateTime(booking.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BookingStatusPill status={booking.status} courier={isCourier} driverAssigned={Boolean(driver.data?.assigned)} />
          <span className="rounded-xl border border-border bg-surface-raised px-4 py-2 text-sm text-white">
            {!booking.totalAmount
              ? 'Not yet priced'
              : booking.amountPaid >= booking.totalAmount
                ? `${formatCurrency(booking.totalAmount / 100)} · paid in full`
                : booking.amountPaid > 0
                  ? `${formatCurrency(booking.amountPaid / 100)} of ${formatCurrency(booking.totalAmount / 100)} paid`
                  : formatCurrency(booking.totalAmount / 100)}
          </span>
        </div>
      </section>

      {booking.issues && booking.issues.length > 0 && (
        <DraftIssues
          issues={booking.issues}
          onFix={(fix) =>
            fix === 'price' ? quote.mutate() : scrollToSection(fix === 'vehicles' ? 'draft-vehicles' : 'draft-trip')
          }
        />
      )}

      <NextStep
        blocked={Boolean(booking.issues?.some((issue) => issue.severity === 'blocking'))}
        status={booking.status}
        hasQuote={Boolean(booking.quote)}
        totalKobo={booking.quote?.totalKobo ?? booking.totalAmount}
        balanceKobo={booking.balanceDue ?? Math.max(0, booking.totalAmount - booking.amountPaid)}
        balanceDueAt={booking.balanceDueAt ?? null}
        expiresAt={booking.expiresAt ?? null}
        bookedByStaff={Boolean(booking.createdByStaff)}
        courier={isCourier}
        payOptions={payOptions.data}
        payOptionsLoading={payOptions.isPending}
        depositAllowed={depositAllowed}
        depositNote={depositNote}
        busy={quote.isPending || payment.isPending}
        onGetPrice={() => quote.mutate()}
        onPay={(option, channel) => payment.mutate({ option, channel })}
      />

      {isDraft ? (
        <div className="space-y-5">
          {tripCard}
          <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
            <div className="space-y-5">{vehiclesCard}</div>
            <div className="space-y-5">
              {priceCard}
              {showPayments && paymentsCard}
              {manageCard}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <section className="space-y-5">
            {tripCard}
            {priceCard}
            {paymentsCard}
          </section>
          <aside className="space-y-5">
            <BookingChatCard bookingId={booking.id} autoOpen={fromCheckout} courier={isCourier} />
            <DriverCard bookingId={booking.id} status={booking.status} courier={isCourier} />
            <DocumentsCard bookingId={booking.id} />
            {manageCard}
          </aside>
        </div>
      )}
    </div>
  );
}

/** Same frame as the loaded page: back link, header, progress, then the two columns of cards. */
function BookingSkeleton() {
  const bar = 'animate-pulse rounded bg-surface-raised';
  return (
    <div role="status" aria-label="Loading booking" className="mx-auto max-w-6xl space-y-6">
      <div className={`h-4 w-28 ${bar}`} />
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div className="space-y-3">
          <div className={`h-3 w-32 ${bar}`} />
          <div className={`h-8 w-56 ${bar}`} />
          <div className={`h-3 w-40 ${bar}`} />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-6 w-24 animate-pulse rounded-full bg-surface-raised" />
          <div className="h-9 w-40 animate-pulse rounded-xl bg-surface-raised" />
        </div>
      </section>
      <section className="rounded-3xl border border-border bg-surface p-6">
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-1 animate-pulse rounded-full bg-surface-raised" />
              <div className={`h-2.5 w-16 ${bar}`} />
            </div>
          ))}
        </div>
        <div className={`mt-6 h-5 w-48 ${bar}`} />
        <div className={`mt-3 h-3 w-2/3 ${bar}`} />
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="space-y-5">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} icon={false} />
        </div>
        <div className="space-y-5">
          <CardSkeleton rows={2} />
          <CardSkeleton rows={3} />
        </div>
      </div>
    </div>
  );
}
