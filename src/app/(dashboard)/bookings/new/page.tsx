'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Package,
} from 'lucide-react';
import { FleetPicker, isFleetValid } from '@/components/booking/FleetPicker';
import { fleetLines, fleetTotals, toVehiclesInput } from '@/lib/fleet';
import { TRIP_TYPES, needsReturnDate, tripTypeLabel } from '@/types/booking';
import { getBookingLimits } from '@/lib/api/bookings';
import { apiErrorCode } from '@/lib/api/client';
import { LargeGroupNotice } from '@/components/booking/LargeGroupNotice';
import { useChatStore } from '@/store/chat';
import toast from 'react-hot-toast';
import { useBookingStore } from '@/store/booking';
import { ROUTES } from '@/lib/constants';
import { createBooking } from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import {
  estimatePrice,
  getPublicRates,
  listStates,
  type PriceEstimate,
} from '@/lib/api/pricing';
import {
  getVehicleAvailability,
  remainingForTrip,
  listVehicleTypes,
} from '@/lib/api/vehicle-types';
import { formatCurrency } from '@/lib/utils';

/** Fallback until the API answers; the real number is an admin setting. */
const DEFAULT_MAX_PASSENGERS = 500;

function useMaxPassengers() {
  const limits = useQuery({ queryKey: ['booking-limits'], queryFn: getBookingLimits, staleTime: 10 * 60_000 });
  return limits.data?.maxPassengersPerBooking ?? DEFAULT_MAX_PASSENGERS;
}
const STEP_LABELS = ['Trip Type', 'Vehicle', 'Route & Date', 'Review'];

function Steps({ current }: { current: number }) {
  return (
    <div className="mb-10 flex items-center gap-2">
      {STEP_LABELS.map((label, index) => {
        const step = index + 1;
        const done = step < current;
        const active = step === current;
        return (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-all ${
              done ? 'bg-gold text-black' : active ? 'border-2 border-gold bg-gold/20 text-gold' : 'border border-border bg-surface text-gray-500'
            }`}>{done ? <Check size={14} /> : step}</div>
            <span className={`hidden text-xs font-medium sm:block ${active ? 'text-gold' : done ? 'text-gray-300' : 'text-gray-600'}`}>{label}</span>
            {index < STEP_LABELS.length - 1 && <div className={`h-px flex-1 ${done ? 'bg-gold' : 'bg-border'}`} />}
          </div>
        );
      })}
    </div>
  );
}

function Step1() {
  const { bookingType, tripType, setField } = useBookingStore();
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">What would you like to do?</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { type: 'ride' as const, icon: Car, label: 'Book a Ride', description: 'Transport for you and your group' },
          { type: 'courier' as const, icon: Package, label: 'Send a Parcel', description: 'Door-to-door parcel delivery' },
        ].map(({ type, icon: Icon, label, description }) => (
          <button key={type} type="button" onClick={() => setField('bookingType', type)} className={`rounded-2xl border-2 p-6 text-left transition-all ${
            bookingType === type ? 'border-gold bg-gold/10' : 'border-border bg-surface hover:border-gold/40'
          }`}>
            <Icon size={28} className={bookingType === type ? 'text-gold' : 'text-gray-400'} />
            <h3 className="mb-1 mt-3 font-semibold text-white">{label}</h3>
            <p className="text-sm text-gray-400">{description}</p>
            {bookingType === type && <div className="mt-3 flex h-5 w-5 items-center justify-center rounded-full bg-gold"><Check size={12} className="text-black" /></div>}
          </button>
        ))}
      </div>
      {bookingType === 'ride' && (
        <div>
          <h3 className="mb-3 font-semibold text-white">Trip direction</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {TRIP_TYPES.map(({ value, label, description }) => (
              <button key={value} type="button" onClick={() => setField('tripType', value)} className={`rounded-xl border px-3 py-3 text-left transition-all ${
                tripType === value ? 'border-gold bg-gold/10' : 'border-border hover:border-gold/40'
              }`}>
                <span className={`block text-sm font-medium ${tripType === value ? 'text-gold' : 'text-white'}`}>{label}</span>
                <span className="mt-0.5 block text-xs text-gray-500">{description}</span>
              </button>
            ))}
          </div>
          {tripType && <p className="mt-2 rounded-lg border border-border bg-surface p-3 text-xs text-gray-400">Pay in full or request a deposit if your pickup date meets the deposit policy. Final availability and pricing are confirmed by the booking quote.</p>}
        </div>
      )}
    </div>
  );
}

function Step2() {
  const { bookingType, groupSize, fleet, setField } = useBookingStore();
  const maxPassengers = useMaxPassengers();
  const [passengerInput, setPassengerInput] = useState(String(groupSize));
  const types = useQuery({ queryKey: ['vehicle-types', 'public'], queryFn: listVehicleTypes });
  const rates = useQueries({
    queries: (types.data ?? []).map((type) => ({
      queryKey: ['vehicle-rates', type.slug],
      queryFn: () => getPublicRates(type.slug),
      enabled: bookingType === 'ride',
      retry: false,
    })),
  });
  // useQueries keeps the order of `types.data`.
  const rateFor = (slug: string) => rates[(types.data ?? []).findIndex((t) => t.slug === slug)]?.data;

  if (bookingType === 'courier') {
    return (
      <div className="rounded-2xl border border-gold/20 bg-gold/5 p-6">
        <Package size={26} className="text-gold" />
        <h2 className="mt-3 text-xl font-bold text-white">Courier details are collected separately</h2>
        <p className="mt-2 text-sm leading-6 text-gray-400">Continue to the parcel request form to provide recipient contact details and parcel size. Courier pricing and payment are not live yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Choose your vehicles</h2>
        <p className="mt-1 text-sm text-gray-400">Pick any mix you like, e.g. a few cars for VIPs plus 14- and 18-seater Hiace buses and Coasters for everyone else.</p>
      </div>
      <div>
        <label htmlFor="passenger-count" className="mb-1.5 block text-sm text-gray-400">How many people?</label>
        <input
          id="passenger-count"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={5}
          autoComplete="off"
          placeholder={`1–${maxPassengers}`}
          value={passengerInput}
          onChange={(event) => {
            const value = event.target.value.replace(/\D/g, '');
            setPassengerInput(value);
            setField('groupSize', value ? Number(value) : 0);
          }}
          onBlur={() => {
            if (!passengerInput) {
              setPassengerInput('1');
              setField('groupSize', 1);
            }
          }}
          aria-describedby="passenger-count-hint"
          className="w-40 rounded-xl border border-border bg-surface px-4 py-3 text-white placeholder:text-gray-600 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
        />
        <span className="ml-3 text-sm text-gray-500">passengers</span>
        <p id="passenger-count-hint" className="mt-2 max-w-lg text-xs leading-5 text-gray-500">You can book up to {maxPassengers} passengers here; our team books bigger groups for you. Your vehicles need at least one seat per passenger.</p>
        {groupSize > maxPassengers && <LargeGroupNotice max={maxPassengers} />}
      </div>

      {types.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2">{[1, 2].map((item) => <div key={item} className="h-52 animate-pulse rounded-2xl bg-surface" />)}</div>
      ) : types.isError ? (
        <div className="rounded-xl border border-red-400/20 p-4 text-sm text-red-200">
          Vehicle choices could not be loaded: {extractApiError(types.error)}
          <button type="button" onClick={() => void types.refetch()} className="ml-3 text-gold underline">Retry</button>
        </div>
      ) : (
        <FleetPicker
          types={types.data ?? []}
          value={fleet}
          onChange={(next) => setField('fleet', next)}
          groupSize={groupSize}
          renderExtra={(type) => {
            const rate = rateFor(type.slug);
            return (
              <>
                {type.description && <p className="mt-1 hidden text-xs text-gray-500 sm:block">{type.description}</p>}
                {rate && (
                  <p className="mt-1 text-xs text-gold/80">
                    From {formatCurrency(Math.min(rate.baseRatePerDayWithinRegionKobo, rate.baseRatePerDayOutstationKobo) / 100)}/day per vehicle
                  </p>
                )}
              </>
            );
          }}
        />
      )}
    </div>
  );
}

function Step3() {
  const {
    bookingType,
    tripType,
    pickupLocation,
    dropoffLocation,
    originState,
    destinationState,
    pickupDate,
    dropoffDate,
    setField,
  } = useBookingStore();
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });

  if (bookingType === 'courier') {
    return <div className="rounded-2xl border border-border bg-surface p-6 text-sm leading-6 text-gray-400">Use the parcel form to add pickup and delivery addresses, recipient contact details, parcel size and instructions.</div>;
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-white">Set your route & schedule</h2>
      {states.isError && <p role="alert" className="text-sm text-red-200">State options couldn&apos;t be loaded: {extractApiError(states.error)}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-gray-400">Pickup state
          <select value={originState} onChange={(event) => setField('originState', event.target.value)} className="mt-1.5 block w-full rounded-xl border border-border bg-surface px-4 py-3 text-white">
            <option value="">Select pickup state</option>{states.data?.filter((item) => item.canBeOrigin).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-400">Destination state
          <select value={destinationState} onChange={(event) => setField('destinationState', event.target.value)} className="mt-1.5 block w-full rounded-xl border border-border bg-surface px-4 py-3 text-white">
            <option value="">Select destination state</option>{states.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
      </div>
      {[
        { key: 'pickupLocation' as const, label: 'Pickup address', placeholder: 'Enter the full pickup address', value: pickupLocation },
        { key: 'dropoffLocation' as const, label: 'Destination address', placeholder: 'Enter the full destination address', value: dropoffLocation },
      ].map(({ key, label, placeholder, value }) => (
        <label key={key} className="block text-sm text-gray-400">
          <MapPin size={12} className="mr-1 inline text-gold" />{label}
          <input type="text" minLength={3} maxLength={300} placeholder={placeholder} value={value} onChange={(event) => setField(key, event.target.value)} className="mt-1.5 block w-full rounded-xl border border-border bg-surface px-4 py-3 text-white placeholder:text-gray-600 focus:border-gold focus:outline-none" />
        </label>
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <DateTimePicker label="Pickup date and time" value={pickupDate} onChange={(value) => setField('pickupDate', value)} />
        {needsReturnDate(tripType) && (
          <DateTimePicker label="Return date and time" value={dropoffDate} minValue={pickupDate ?? undefined} onChange={(value) => setField('dropoffDate', value)} />
        )}
      </div>
    </div>
  );
}

function Step4() {
  const {
    bookingType,
    tripType,
    fleet,
    groupSize,
    originState,
    destinationState,
    pickupLocation,
    dropoffLocation,
    pickupDate,
    dropoffDate,
  } = useBookingStore();
  const types = useQuery({ queryKey: ['vehicle-types', 'public'], queryFn: listVehicleTypes });
  const lines = fleetLines(fleet, types.data);
  const totals = fleetTotals(lines);
  const vehiclesInput = toVehiclesInput(lines);
  const from = pickupDate?.slice(0, 10) ?? '';
  const to = needsReturnDate(tripType) && dropoffDate ? dropoffDate.slice(0, 10) : from;
  const estimate = useQuery({
    queryKey: ['price-estimate', vehiclesInput, tripType, originState, destinationState, pickupDate, dropoffDate],
    queryFn: () => estimatePrice({
      vehicles: vehiclesInput,
      tripType: tripType!,
      originState,
      destinationState,
      pickupDate: new Date(pickupDate!).toISOString(),
      ...(needsReturnDate(tripType) && dropoffDate ? { returnDate: new Date(dropoffDate).toISOString() } : {}),
    }),
    enabled: Boolean(bookingType === 'ride' && lines.length && tripType && originState && destinationState && pickupDate && (!needsReturnDate(tripType) || dropoffDate)),
    retry: false,
  });
  // Only types with a fleet limit can run out; unlimited types are sourced on demand.
  const limitedLines = lines.filter((line) => line.type.maxQuantity !== null);
  const availabilityChecks = useQueries({
    queries: limitedLines.map((line) => ({
      queryKey: ['vehicle-availability', line.type.slug, from, to, line.quantity],
      queryFn: () => getVehicleAvailability(line.type.slug, from, to, line.quantity),
      enabled: Boolean(bookingType === 'ride' && from && to),
      retry: false,
    })),
  });
  const availabilityPending = availabilityChecks.some((check) => check.isPending);
  const availabilityError = availabilityChecks.find((check) => check.isError)?.error;
  const allAvailable = availabilityChecks.every((check) => check.data?.available);
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });
  const stateName = (slug: string) => states.data?.find((item) => item.slug === slug)?.name ?? slug;

  if (bookingType === 'courier') {
    return <div className="space-y-4"><h2 className="text-xl font-bold text-white">Continue to parcel request</h2><p className="rounded-xl border border-gold/20 bg-gold/5 p-4 text-sm leading-6 text-gray-300">The courier form collects recipient details and parcel size. Courier pricing and payment are not available yet.</p></div>;
  }

  const estimateData: PriceEstimate | undefined = estimate.data;
  const rows = [
    { label: 'Trip', value: tripTypeLabel(tripType) },
    ...lines.map((line) => ({
      label: line.type.name,
      value: `${line.quantity} × ${line.type.seatCapacity} seats = ${line.quantity * line.type.seatCapacity} seats`,
    })),
    { label: 'Fleet total', value: `${totals.vehicles} vehicle${totals.vehicles === 1 ? '' : 's'} · ${totals.seats} seats` },
    { label: 'Pickup', value: `${stateName(originState)} · ${pickupLocation || '—'}` },
    { label: 'Destination', value: `${stateName(destinationState)} · ${dropoffLocation || '—'}` },
    { label: 'Pickup date', value: pickupDate ? new Date(pickupDate).toLocaleString('en-NG') : '—' },
    ...(needsReturnDate(tripType) ? [{ label: 'Return', value: dropoffDate ? new Date(dropoffDate).toLocaleString('en-NG') : '—' }] : []),
    { label: 'Passengers', value: `${groupSize} passenger${groupSize === 1 ? '' : 's'}` },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">Review your booking</h2>
      <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {rows.map(({ label, value }) => <div key={label} className="flex justify-between gap-4 px-5 py-3.5"><span className="text-sm text-gray-400">{label}</span><span className="text-right text-sm font-medium text-white">{value}</span></div>)}
      </div>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <div><h3 className="font-semibold text-white">Availability</h3><p className="mt-1 text-xs text-gray-500">Live fleet check for your travel dates</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            availabilityPending ? 'bg-gray-400/10 text-gray-300' : availabilityError ? 'bg-orange-400/10 text-orange-200' : allAvailable ? 'bg-emerald-400/10 text-emerald-300' : 'bg-red-400/10 text-red-300'
          }`}>
            {availabilityPending ? 'Checking…' : availabilityError ? 'Needs confirmation' : allAvailable ? 'Available' : 'Limited'}
          </span>
        </div>
        {availabilityError ? <p className="mt-3 text-xs text-gray-400">{extractApiError(availabilityError)}. Operations can confirm the requested fleet.</p> : null}
        {!availabilityError && (
          <ul className="mt-3 space-y-1.5 text-sm text-gray-300">
            {lines.map((line) => {
              const check = availabilityChecks[limitedLines.indexOf(line)];
              const remaining = check?.data ? remainingForTrip(check.data) : null;
              return (
                <li key={line.type.slug} className="flex justify-between gap-3">
                  <span className="text-gray-400">{line.quantity} × {line.type.name}</span>
                  <span className={check?.data && !check.data.available ? 'text-red-300' : ''}>
                    {line.type.maxQuantity === null || (check?.data && remaining === null)
                      ? 'Available on request'
                      : remaining !== null
                        ? `${remaining} left on these dates`
                        : check?.isError
                          ? 'To be confirmed'
                          : 'Checking…'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-gray-500">Vehicles are not reserved until checkout.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <div><h3 className="font-semibold text-white">Estimated price</h3><p className="mt-1 text-xs text-gray-500">Public estimate; not a locked quote</p></div>
          {estimate.isPending && estimate.fetchStatus === 'fetching' && <span className="text-xs text-gray-500">Calculating…</span>}
        </div>
        {estimate.isError ? (
          <p className="mt-3 text-sm text-gray-400">An estimate isn&apos;t available for this route yet: {extractApiError(estimate.error)}. You can still save the request for operations review.</p>
        ) : estimateData ? (
          <>
            <ul className="mt-3 divide-y divide-border">{estimateData.lineItems.map((item, index) => <li key={`${item.code}-${index}`} className="flex justify-between gap-3 py-2.5 text-sm"><span className="text-gray-400">{item.label}{item.vehicles > 1 ? ` (×${item.vehicles})` : ''}</span><span className="font-medium text-white">{formatCurrency(item.amountKobo / 100)}</span></li>)}</ul>
            {estimateData.serviceFeeKobo > 0 && <div className="flex justify-between py-2 text-sm"><span className="text-gray-400">Service fee</span><span className="text-white">{formatCurrency(estimateData.serviceFeeKobo / 100)}</span></div>}
            {estimateData.taxKobo > 0 && <div className="flex justify-between py-2 text-sm"><span className="text-gray-400">Tax</span><span className="text-white">{formatCurrency(estimateData.taxKobo / 100)}</span></div>}
            <div className="mt-3 flex justify-between border-t border-border pt-3 font-bold text-white"><span>Estimated total</span><span>{formatCurrency(estimateData.totalKobo / 100)}</span></div>
          </>
        ) : <p className="mt-3 text-sm text-gray-500">Add a vehicle, route and dates to calculate an estimate.</p>}
      </section>

      <p className="rounded-xl border border-gold/30 bg-gold/10 p-4 text-sm text-gold">Saving creates a draft request only. No vehicle is reserved and this estimate is not a final quote.</p>
    </div>
  );
}

export default function NewBookingPage() {
  const router = useRouter();
  const client = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const maxPassengers = useMaxPassengers();
  const {
    step,
    nextStep,
    prevStep,
    bookingType,
    tripType,
    fleet,
    pickupLocation,
    dropoffLocation,
    originState,
    destinationState,
    pickupDate,
    dropoffDate,
    groupSize,
  } = useBookingStore();
  const types = useQuery({ queryKey: ['vehicle-types', 'public'], queryFn: listVehicleTypes });

  function canProceed() {
    if (step === 1) return Boolean(bookingType && (bookingType === 'courier' || tripType));
    if (step === 2) {
      if (bookingType === 'courier') return true;
      if (groupSize < 1 || groupSize > maxPassengers) return false;
      return isFleetValid(types.data ?? [], fleet, groupSize);
    }
    if (step === 3) {
      if (bookingType === 'courier') return true;
      return Boolean(
        originState &&
        destinationState &&
        pickupLocation.trim() &&
        dropoffLocation.trim() &&
        pickupDate &&
        (!needsReturnDate(tripType) || dropoffDate),
      );
    }
    return true;
  }

  async function submit() {
    if (bookingType === 'courier') {
      router.push(ROUTES.COURIER);
      return;
    }
    const lines = fleetLines(fleet, types.data);
    if (!lines.length || !tripType || !pickupDate || !originState || !destinationState) return;
    try {
      setIsSubmitting(true);
      const booking = await createBooking({
        type: 'ride',
        tripType,
        vehicles: toVehiclesInput(lines),
        originState,
        destinationState,
        pickupLocation: pickupLocation.trim(),
        dropoffLocation: dropoffLocation.trim(),
        pickupDate: new Date(pickupDate).toISOString(),
        ...(needsReturnDate(tripType) && dropoffDate ? { returnDate: new Date(dropoffDate).toISOString() } : {}),
        groupSize,
        passengerCountConfirmed: true,
      });
      toast.success('Trip request saved as a draft');
      void client.invalidateQueries({ queryKey: ['bookings'] });
      router.push(`/bookings/${booking.id}`);
    } catch (error) {
      toast.error(extractApiError(error));
      // Too big to self-book (limit changed meanwhile): hand over to the team.
      if (apiErrorCode(error) === 'GROUP_TOO_LARGE') useChatStore.getState().openWidget();
    } finally {
      setIsSubmitting(false);
    }
  }

  const content = [<Step1 key="trip" />, <Step2 key="vehicle" />, <Step3 key="route" />, <Step4 key="review" />];

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-black text-white">New Booking</h1>
      <div className="rounded-2xl border border-border bg-surface p-6 lg:p-8">
        <Steps current={step} />
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
            {content[step - 1]}
          </motion.div>
        </AnimatePresence>
        <div className="mt-8 flex gap-3 border-t border-border pt-6">
          {step > 1 && <button type="button" onClick={prevStep} className="flex items-center gap-2 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-gray-300 hover:border-gray-500 hover:text-white"><ChevronLeft size={16} /> Back</button>}
          <button type="button" onClick={step === 4 ? submit : nextStep} disabled={!canProceed() || isSubmitting} className="ml-auto flex items-center gap-2 rounded-xl bg-gold px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-40">
            {isSubmitting ? 'Saving request…' : step === 4 ? (bookingType === 'courier' ? 'Open courier form' : 'Save trip request') : 'Continue'} <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
