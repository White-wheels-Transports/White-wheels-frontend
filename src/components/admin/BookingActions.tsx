'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleDollarSign, CreditCard, FileEdit, ReceiptText, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { FleetPicker } from '@/components/booking/FleetPicker';
import { listVehicleTypes } from '@/lib/api/vehicle-types';
import { fleetLines, selectionFromVehicles, toVehiclesInput, type FleetSelection } from '@/lib/fleet';
import {
  adjustAdminBookingPrice,
  issueAdminRefund,
  quoteAdminBooking,
  recordOfflinePayment,
  updateAdminBooking,
  updateAdminBookingStatus,
} from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import { needsReturnDate, type AdminBookingDetail } from '@/types/booking';
import { useAuthStore } from '@/store/auth';
import { providerName } from '@/lib/api/refunds';
import { formatCurrency } from '@/lib/utils';
import { RefundActions, RefundStatusBadge } from './RefundActions';
import { bookingStatusLabel } from '@/lib/status';

function localDateTime(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function BookingActions({ detail }: { detail: AdminBookingDetail }) {
  const client = useQueryClient();
  const role = useAuthStore((state) => state.user?.role);
  const privileged = role === 'admin' || role === 'sub_admin';
  const booking = detail.booking;
  const [route, setRoute] = useState({
    pickupLocation: booking.pickupLocation ?? '',
    dropoffLocation: booking.dropoffLocation ?? '',
    originState: booking.originState ?? '',
    destinationState: booking.destinationState ?? '',
    pickupDate: localDateTime(booking.pickupDate),
    returnDate: localDateTime(booking.returnDate),
    groupSize: booking.groupSize ? String(booking.groupSize) : '',
  });
  const vehicleTypes = useQuery({ queryKey: ['vehicle-types', 'public'], queryFn: listVehicleTypes, enabled: booking.status === 'draft' });
  const [fleet, setFleet] = useState<FleetSelection>(() => selectionFromVehicles(booking.vehicles));
  const [status, setStatus] = useState<'in_progress' | 'completed' | 'cancelled'>(
    booking.status === 'confirmed' ? 'in_progress' : booking.status === 'in_progress' ? 'completed' : 'cancelled',
  );
  const [reason, setReason] = useState('');
  const [refundOverride, setRefundOverride] = useState('');
  const [price, setPrice] = useState({ type: 'discount' as 'discount' | 'surcharge' | 'override', amount: '', kind: 'other' as 'toll' | 'fuel' | 'penalty' | 'other', reason: '' });
  const [offline, setOffline] = useState({ option: 'full' as 'full' | 'half', method: 'bank_transfer' as 'cash' | 'bank_transfer' | 'pos' | 'other', externalReference: '', note: '' });
  const [refund, setRefund] = useState({ amount: '', reason: '' });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['admin-booking', booking.id] });
    void client.invalidateQueries({ queryKey: ['admin-bookings'] });
    void client.invalidateQueries({ queryKey: ['admin-metrics'] });
  };
  const onSuccess = (message: string) => () => { toast.success(message); setReason(''); refresh(); };
  const onError = (error: unknown) => toast.error(extractApiError(error));

  const update = useMutation({
    mutationFn: () => {
      if (!route.pickupDate) throw new Error('Choose a pickup date and time');
      if (needsReturnDate(booking.tripType) && !route.returnDate) {
        throw new Error('Choose a return date and time');
      }
      const lines = fleetLines(fleet, vehicleTypes.data);
      if (!lines.length) throw new Error('Choose at least one vehicle');
      return updateAdminBooking(booking.id, {
        pickupLocation: route.pickupLocation.trim(),
        dropoffLocation: route.dropoffLocation.trim(),
        originState: route.originState,
        destinationState: route.destinationState,
        pickupDate: new Date(route.pickupDate).toISOString(),
        ...(route.returnDate ? { returnDate: new Date(route.returnDate).toISOString() } : { returnDate: null }),
        groupSize: Number(route.groupSize),
        vehicles: toVehiclesInput(lines),
        passengerCountConfirmed: true,
      });
    },
    onSuccess: onSuccess('Draft booking updated'),
    onError,
  });
  const quote = useMutation({
    mutationFn: () => quoteAdminBooking(booking.id),
    onSuccess: onSuccess('Booking quoted'),
    onError,
  });
  const changeStatus = useMutation({
    mutationFn: () => updateAdminBookingStatus(booking.id, {
      status,
      reason: reason.trim(),
      ...(status === 'cancelled' && privileged && refundOverride !== ''
        ? { refundOverrideKobo: Math.round(Number(refundOverride) * 100) }
        : {}),
    }),
    onSuccess: onSuccess('Booking status updated'),
    onError,
  });
  const adjust = useMutation({
    mutationFn: () => adjustAdminBookingPrice(booking.id, {
      type: price.type,
      amountKobo: Math.round(Number(price.amount) * 100),
      ...(price.type === 'surcharge' ? { kind: price.kind } : {}),
      reason: price.reason.trim(),
    }),
    onSuccess: onSuccess('Price adjustment saved'),
    onError,
  });
  const recordPayment = useMutation({
    mutationFn: () => recordOfflinePayment(booking.id, {
      option: booking.amountPaid > 0 ? 'balance' : offline.option,
      method: offline.method,
      ...(offline.externalReference.trim() ? { externalReference: offline.externalReference.trim() } : {}),
      ...(offline.note.trim() ? { note: offline.note.trim() } : {}),
    }),
    onSuccess: onSuccess('Offline payment recorded'),
    onError,
  });
  const issueRefund = useMutation({
    mutationFn: () => issueAdminRefund(booking.id, {
      amountKobo: Math.round(Number(refund.amount) * 100),
      reason: refund.reason.trim(),
    }),
    onSuccess: onSuccess('Refund created'),
    onError,
  });
  const canChangeStatus = ['draft', 'pending_payment', 'partially_paid', 'confirmed', 'in_progress'].includes(booking.status);
  const statusOptions = booking.status === 'confirmed'
    ? ['in_progress', 'cancelled'] as const
    : booking.status === 'in_progress'
      ? ['completed', 'cancelled'] as const
      : ['cancelled'] as const;
  const canRecordOffline = !['cancelled', 'expired', 'completed'].includes(booking.status);
  // What a full payment would be (the quote total until checkout fixes the booking total).
  const offlineTotal = booking.totalAmount || detail.quote?.totalKobo || 0;
  // Staff can book for anyone but never pay for an account holder: they pay in their app.
  // Only walk-in guests (no account) pay at the desk.
  const customerPaysInApp = Boolean(booking.organizerId);

  return (
    <section className="space-y-5 rounded-2xl border border-gold/20 bg-surface p-5 sm:p-6">
      <div>
        <h2 className="font-bold text-white">Operations actions</h2>
        <p className="mt-1 text-xs text-gray-500">Actions are validated by your assigned backend permissions and recorded in the audit trail.</p>
      </div>

      {booking.status === 'draft' && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><FileEdit size={15} className="text-gold" /><h3 className="text-sm font-semibold text-white">Edit draft request</h3></div>
            <button type="button" onClick={() => quote.mutate()} disabled={quote.isPending} className="rounded-lg bg-gold px-3 py-2 text-xs font-bold text-black disabled:opacity-50">{quote.isPending ? 'Quoting…' : 'Generate quote'}</button>
          </div>
          <form onSubmit={(event) => { event.preventDefault(); update.mutate(); }} className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-gray-400">Origin state<input required value={route.originState} onChange={(event) => setRoute({ ...route, originState: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <label className="text-xs text-gray-400">Destination state<input required value={route.destinationState} onChange={(event) => setRoute({ ...route, destinationState: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <label className="text-xs text-gray-400 sm:col-span-2">Pickup address<input required value={route.pickupLocation} onChange={(event) => setRoute({ ...route, pickupLocation: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <label className="text-xs text-gray-400 sm:col-span-2">Destination address<input required value={route.dropoffLocation} onChange={(event) => setRoute({ ...route, dropoffLocation: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <DateTimePicker label="Pickup date and time" value={route.pickupDate} onChange={(value) => setRoute({ ...route, pickupDate: value ?? '' })} />
            {needsReturnDate(booking.tripType) && <DateTimePicker label="Return date and time" value={route.returnDate} minValue={route.pickupDate} onChange={(value) => setRoute({ ...route, returnDate: value ?? '' })} />}
            <label className="text-xs text-gray-400">Passengers<input required type="number" min={1} max={10000} value={route.groupSize} onChange={(event) => setRoute({ ...route, groupSize: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <div className="sm:col-span-2">
              <p className="mb-2 text-xs text-gray-400">Vehicles</p>
              <FleetPicker compact types={vehicleTypes.data ?? []} value={fleet} onChange={setFleet} groupSize={Number(route.groupSize) || 0} />
            </div>
            <button type="submit" disabled={update.isPending} className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><RefreshCw size={13} /> Save draft</button>
          </form>
        </div>
      )}

      {canChangeStatus && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (status === 'cancelled' && !window.confirm(`Cancel booking ${booking.reference}? The customer is told and any refund follows the policy.`)) return;
            changeStatus.mutate();
          }}
          className="space-y-3 border-t border-border pt-4"
        >
          {statusOptions.length > 1 ? (
            <div className="flex items-center gap-2"><RefreshCw size={15} className="text-gold" /><h3 className="text-sm font-semibold text-white">Move the trip along</h3></div>
          ) : (
            <div className="flex items-center gap-2"><XCircle size={15} className="text-red-300" /><h3 className="text-sm font-semibold text-white">Cancel this booking</h3></div>
          )}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-end">
            {statusOptions.length > 1 && (
              <label className="text-xs text-gray-400">New status<select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white">{statusOptions.map((item) => <option key={item} value={item}>{bookingStatusLabel(item)}</option>)}</select></label>
            )}
            <label className={`text-xs text-gray-400 ${statusOptions.length > 1 ? '' : 'sm:col-span-2'}`}>Reason<input required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Add a reason for the audit record" className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            {status === 'cancelled' && privileged && <label className="text-xs text-gray-400">Refund override (NGN, optional)<input type="number" min="0" step="0.01" value={refundOverride} onChange={(event) => setRefundOverride(event.target.value)} placeholder="Leave empty to follow the policy" className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>}
          </div>
          <button
            type="submit"
            disabled={changeStatus.isPending}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${status === 'cancelled' ? 'border border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20' : 'bg-gold text-black hover:bg-yellow-400'}`}
          >
            {changeStatus.isPending ? 'Updating…' : status === 'cancelled' ? 'Cancel booking' : `Mark as ${bookingStatusLabel(status).toLowerCase()}`}
          </button>
        </form>
      )}

      {canRecordOffline && customerPaysInApp && (
        <div className="flex items-start gap-2 border-t border-border pt-4">
          <CreditCard size={15} className="mt-0.5 shrink-0 text-gold" />
          <p className="text-xs leading-5 text-gray-400">
            {detail.quote || booking.status !== 'draft'
              ? `${booking.customer.name || 'The customer'} pays for this booking in their app. It shows up under their bookings with a pay button.`
              : 'Generate a quote so the customer can pay for this booking in their app.'}
          </p>
        </div>
      )}

      {canRecordOffline && !customerPaysInApp && (booking.status !== 'draft' || Boolean(detail.quote)) && (
        <div className="border-t border-border pt-4">
          <div className="mb-3 flex items-center gap-2"><CreditCard size={15} className="text-gold" /><h3 className="text-sm font-semibold text-white">Record offline payment</h3></div>
          <form onSubmit={(event) => { event.preventDefault(); recordPayment.mutate(); }} className="grid gap-3 sm:grid-cols-2">
            {booking.amountPaid > 0 ? (
                    <p className="text-xs text-gray-400 sm:col-span-2">Balance to record: <span className="font-semibold text-white">{formatCurrency(Math.max(0, booking.totalAmount - booking.amountPaid) / 100)}</span></p>
                  ) : (
                    <label className="text-xs text-gray-400">Amount<select value={offline.option} onChange={(event) => setOffline({ ...offline, option: event.target.value as typeof offline.option })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white"><option value="full">Pay in full{offlineTotal ? ` (${formatCurrency(offlineTotal / 100)})` : ''}</option><option value="half">Pay half now{offlineTotal ? ` (${formatCurrency(Math.round(offlineTotal / 2) / 100)}, balance later)` : ''}</option></select></label>
                  )}
            <label className="text-xs text-gray-400">Method<select value={offline.method} onChange={(event) => setOffline({ ...offline, method: event.target.value as typeof offline.method })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white"><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="pos">POS</option><option value="other">Other</option></select></label>
            <label className="text-xs text-gray-400">External reference (optional)<input maxLength={100} value={offline.externalReference} onChange={(event) => setOffline({ ...offline, externalReference: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <label className="text-xs text-gray-400">Note (optional)<input maxLength={500} value={offline.note} onChange={(event) => setOffline({ ...offline, note: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
            <button type="submit" disabled={recordPayment.isPending} className="justify-self-start rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-yellow-400 disabled:opacity-50 sm:col-span-2">{recordPayment.isPending ? 'Recording…' : 'Record payment'}</button>
          </form>
        </div>
      )}

      {privileged && (
        <>
          {['draft', 'pending_payment', 'partially_paid'].includes(booking.status) && detail.quote && (
            <div className="border-t border-border pt-4">
              <div className="mb-3 flex items-center gap-2"><CircleDollarSign size={15} className="text-gold" /><h3 className="text-sm font-semibold text-white">Adjust quote</h3></div>
              <form onSubmit={(event) => { event.preventDefault(); adjust.mutate(); }} className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-400">Adjustment<select value={price.type} onChange={(event) => setPrice({ ...price, type: event.target.value as typeof price.type })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white"><option value="discount">Discount</option><option value="surcharge">Surcharge</option><option value="override">Override</option></select></label>
                <label className="text-xs text-gray-400">Amount (NGN)<input required min="0" step="0.01" type="number" value={price.amount} onChange={(event) => setPrice({ ...price, amount: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
                {price.type === 'surcharge' && <label className="text-xs text-gray-400">Surcharge kind<select value={price.kind} onChange={(event) => setPrice({ ...price, kind: event.target.value as typeof price.kind })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white"><option value="other">Other</option><option value="toll">Toll</option><option value="fuel">Fuel</option><option value="penalty">Penalty</option></select></label>}
                <label className="text-xs text-gray-400 sm:col-span-2">Reason<input required minLength={3} maxLength={300} value={price.reason} onChange={(event) => setPrice({ ...price, reason: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
                <button type="submit" disabled={adjust.isPending} className="justify-self-start rounded-lg border border-gold/30 px-4 py-2.5 text-sm font-semibold text-gold hover:bg-gold/10 disabled:opacity-50 sm:col-span-2">Apply adjustment</button>
              </form>
            </div>
          )}

          <div className="border-t border-border pt-4">
            <div className="mb-3 flex items-center gap-2"><ShieldAlert size={15} className="text-orange-300" /><h3 className="text-sm font-semibold text-white">Manual refund</h3></div>
            <form onSubmit={(event) => { event.preventDefault(); issueRefund.mutate(); }} className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-gray-400">Amount (NGN)<input required min="0.01" step="0.01" type="number" value={refund.amount} onChange={(event) => setRefund({ ...refund, amount: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
              <label className="text-xs text-gray-400">Reason<input required minLength={3} maxLength={500} value={refund.reason} onChange={(event) => setRefund({ ...refund, reason: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" /></label>
              <button type="submit" disabled={issueRefund.isPending} className="justify-self-start rounded-lg border border-orange-300/30 px-4 py-2.5 text-sm font-semibold text-orange-200 hover:bg-orange-300/10 disabled:opacity-50 sm:col-span-2">{issueRefund.isPending ? 'Issuing…' : 'Issue refund'}</button>
            </form>
          </div>
        </>
      )}

      {detail.refunds.length > 0 && (
        <div className="border-t border-border pt-4">
          <div className="mb-3 flex items-center gap-2"><ReceiptText size={15} className="text-gold" /><h3 className="text-sm font-semibold text-white">Refunds</h3></div>
          <ul className="space-y-2">
            {detail.refunds.map((item) => (
              <li key={item.id} className="rounded-lg border border-border px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{formatCurrency(item.amountKobo / 100)}</span>
                    <RefundStatusBadge refund={item} />
                  </div>
                  <span className="font-mono text-[11px] text-gray-500">{item.reference}</span>
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  Back through {providerName(item.provider)}
                  {(() => { const paid = detail.payments.find((p) => p.id === item.paymentId); return paid ? ` to payment ${paid.reference}` : ''; })()}
                  {' · '}{item.reason}
                </p>
                <div className="mt-2"><RefundActions refund={item} privileged={privileged} onChanged={refresh} /></div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!canRecordOffline && <p className="border-t border-border pt-4 text-xs leading-5 text-gray-500">This booking is closed; operational payment actions are unavailable.</p>}
    </section>
  );
}
