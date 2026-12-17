'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounced } from '@/hooks/useDebounced';
import {
  CalendarDays,
  Car,
  ChevronRight,
  Clock3,
  ClipboardList,
  Download,
  Mail,
  Phone,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Input } from '@/components/ui/Input';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { Select } from '@/components/ui/Select';
import { StateSelect } from '@/components/ui/StateSelect';
import { digitsOnly, wholeNumberInput } from '@/lib/number-input';
import { createAdminBooking, exportAdminBookings, listAdminBookings } from '@/lib/api/bookings';
import { extractApiError } from '@/lib/api/client';
import { formatCurrency } from '@/lib/utils';
import { fleetLabel } from '@/lib/fleet';
import { TRIP_TYPES, needsReturnDate, type TripStatus } from '@/types/booking';
import { CustomerPicker, type BookFor } from '@/components/admin/CustomerPicker';
import { listStates } from '@/lib/api/pricing';
import { listVehicleTypes } from '@/lib/api/vehicle-types';
import { FleetPicker } from '@/components/booking/FleetPicker';
import { fleetLines, toVehiclesInput, type FleetSelection } from '@/lib/fleet';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';
import { paymentStatusLabel } from '@/lib/status';
import { Skeleton } from '@/components/ui/Skeleton';

const formSelect = 'mt-1.5 h-[46px] rounded-lg bg-surface-raised';

const STATUSES: { label: string; value: TripStatus | '' }[] = [
  { label: 'All requests', value: '' },
  { label: 'Draft requests', value: 'draft' },
  { label: 'Awaiting payment', value: 'pending_payment' },
  { label: 'Part-paid', value: 'partially_paid' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'In progress', value: 'in_progress' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Expired', value: 'expired' },
];

function formatDate(value: string | null) {
  if (!value) return 'Pickup date not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Pickup date not set';
  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

export default function AdminBookingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Keyset paging: the cursor that opened each page we've visited (null = first).
  // "Next" pushes the server's nextCursor, "Previous" pops; every page costs the
  // server the same however deep it is (no skip over earlier rows).
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const page = cursors.length;
  const cursor = cursors[cursors.length - 1];
  const firstPage = () => setCursors([null]);
  const [status, setStatus] = useState<TripStatus | ''>('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [bookFor, setBookFor] = useState<BookFor>({ kind: 'account', customer: null });
  const [draft, setDraft] = useState({
    tripType: 'one_way',
    originState: '',
    destinationState: '',
    pickupLocation: '',
    dropoffLocation: '',
    pickupDate: '',
    returnDate: '',
    groupSize: '1',
  });
  const [fleet, setFleet] = useState<FleetSelection>({});
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });
  const vehicles = useQuery({ queryKey: ['vehicle-types', 'public'], queryFn: listVehicleTypes });
  const searchTerm = useDebounced(search.trim());
  const requests = useQuery({
    queryKey: ['admin-bookings', cursor, status, searchTerm],
    queryFn: () => listAdminBookings({
      cursor: cursor ?? undefined,
      limit: 20,
      status: status || undefined,
      search: searchTerm || undefined,
      sortBy: 'createdAt',
      order: 'desc',
    }),
    // Keep the current rows on screen while the next page / search loads.
    placeholderData: keepPreviousData,
  });
  const data = requests.data;
  const pageCount = data?.totalPages ?? 0;
  const create = useMutation({
    mutationFn: () => {
      const lines = fleetLines(fleet, vehicles.data);
      if (!lines.length) throw new Error('Choose at least one vehicle');
      if (!draft.pickupDate) throw new Error('Choose a pickup date and time');
      if (needsReturnDate(draft.tripType) && !draft.returnDate) {
        throw new Error('Choose a return date and time');
      }
      const groupSize = Number(draft.groupSize);
      if (bookFor.kind === 'account' && !bookFor.customer) throw new Error('Choose the customer this booking is for');
      return createAdminBooking({
        type: 'ride',
        ...(bookFor.kind === 'account'
          ? { userId: bookFor.customer!.id }
          : {
              guest: {
                fullName: bookFor.fullName.trim(),
                phone: bookFor.phone.trim(),
                ...(bookFor.email.trim() ? { email: bookFor.email.trim() } : {}),
              },
            }),
        tripType: draft.tripType,
        vehicles: toVehiclesInput(lines),
        originState: draft.originState,
        destinationState: draft.destinationState,
        pickupLocation: draft.pickupLocation.trim(),
        dropoffLocation: draft.dropoffLocation.trim(),
        pickupDate: new Date(draft.pickupDate).toISOString(),
        ...(needsReturnDate(draft.tripType) && draft.returnDate ? { returnDate: new Date(draft.returnDate).toISOString() } : {}),
        groupSize,
        passengerCountConfirmed: true,
      });
    },
    onSuccess: (booking: { id?: string }) => {
      toast.success(bookFor.kind === 'account' ? `Draft created in ${bookFor.customer?.fullName ?? 'the customer'}'s account` : 'Walk-in draft created');
      setCreateOpen(false);
      setFleet({});
      setBookFor({ kind: 'account', customer: null });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      // Next step (quote, then payment) happens on the booking page.
      if (booking?.id) router.push(`/admin/bookings/${booking.id}`);
      setDraft({ tripType: 'one_way', originState: '', destinationState: '', pickupLocation: '', dropoffLocation: '', pickupDate: '', returnDate: '', groupSize: '1' });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const exportCsv = useMutation({
    mutationFn: () => exportAdminBookings({ status: status || undefined, search: search.trim() || undefined, sortBy: 'createdAt', order: 'desc' }),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="relative isolate overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="pointer-events-none absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Operations desk</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">Booking requests</h1>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                Review customer and staff requests, check passenger and route details, and open a booking for its payment and activity history.
              </p>
            </div>
            <div className="flex w-fit shrink-0 items-center gap-3 rounded-2xl border border-border bg-surface-raised/60 px-4 py-3 sm:mt-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold">
                <ClipboardList size={19} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Matching requests</p>
                <p className="text-2xl font-black leading-tight text-white">{requests.isPending ? '—' : data?.total ?? 0}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-border/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-md text-xs leading-5 text-gray-500">Book on a customer&apos;s behalf (large groups, or anyone who&apos;d rather not use the app), or export the current results.</p>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button type="button" onClick={() => setCreateOpen((value) => !value)} className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-yellow-400">
                <Plus size={16} /> Book for a customer
              </button>
              <button type="button" onClick={() => exportCsv.mutate()} disabled={exportCsv.isPending} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-raised/40 px-4 py-3 text-sm font-semibold text-white transition-colors hover:border-gold/40 hover:text-gold disabled:opacity-50">
                <Download size={15} /> {exportCsv.isPending ? 'Exporting…' : 'Export CSV'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {createOpen && (
        <form onSubmit={(event) => { event.preventDefault(); create.mutate(); }} className="grid gap-3 rounded-2xl border border-gold/20 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <h2 className="font-bold text-white">Book a ride for a customer</h2>
            <p className="mt-1 text-xs text-gray-500">Creates a draft. On the next screen, get a quote; a customer with an account then pays in their app. Record a payment only for walk-in guests. No passenger limit applies to staff bookings.</p>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <CustomerPicker value={bookFor} onChange={setBookFor} />
          </div>
          <label className="text-xs font-semibold text-gray-400">Trip type<Select value={draft.tripType} onChange={(tripType) => setDraft({ ...draft, tripType })} options={TRIP_TYPES.map((t) => ({ value: t.value, label: t.label }))} className={formSelect} /></label>
          <label className="text-xs font-semibold text-gray-400">Origin state<StateSelect required ariaLabel="Origin state" placeholder="Choose state" value={draft.originState} onChange={(originState) => setDraft({ ...draft, originState })} options={states.data?.filter((item) => item.canBeOrigin) ?? []} className={formSelect} /></label>
          <label className="text-xs font-semibold text-gray-400">Destination state<StateSelect required ariaLabel="Destination state" placeholder="Choose state" value={draft.destinationState} onChange={(destinationState) => setDraft({ ...draft, destinationState })} options={states.data ?? []} className={formSelect} /></label>
          <Input required minLength={3} maxLength={300} label="Pickup address" value={draft.pickupLocation} onChange={(event) => setDraft({ ...draft, pickupLocation: event.target.value })} />
          <Input required minLength={3} maxLength={300} label="Destination address" value={draft.dropoffLocation} onChange={(event) => setDraft({ ...draft, dropoffLocation: event.target.value })} />
          <DateTimePicker label="Pickup date and time" value={draft.pickupDate} onChange={(value) => setDraft({ ...draft, pickupDate: value ?? '' })} />
          {needsReturnDate(draft.tripType) && <DateTimePicker label="Return date and time" value={draft.returnDate} minValue={draft.pickupDate} onChange={(value) => setDraft({ ...draft, returnDate: value ?? '' })} />}
          <Input required {...wholeNumberInput} label="Passengers" value={draft.groupSize} onChange={(event) => setDraft({ ...draft, groupSize: digitsOnly(event.target.value) })} />
          <div className="sm:col-span-2 lg:col-span-4">
            <p className="mb-2 text-xs font-semibold text-gray-400">Vehicles</p>
            <FleetPicker compact types={vehicles.data ?? []} value={fleet} onChange={setFleet} groupSize={Number(draft.groupSize) || 0} />
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={create.isPending || vehicles.isPending} className="rounded-lg bg-gold px-4 py-2.5 text-sm font-bold text-black disabled:opacity-50">{create.isPending ? 'Creating…' : 'Create draft'}</button>
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-border px-4 py-2.5 text-sm text-gray-300">Close</button>
          </div>
        </form>
      )}

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_230px]">
          <Input
            aria-label="Search booking requests"
            placeholder="Search reference, customer name, email or phone"
            leftIcon={<Search size={16} />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              firstPage();
            }}
          />
          <Select
            ariaLabel="Status"
            value={status}
            onChange={(next) => {
              setStatus(next);
              firstPage();
            }}
            options={STATUSES.map((item) => ({ value: item.value, label: item.label }))}
            className="h-[46px] rounded-lg"
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-bold text-white">All requests</h2>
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
            <p className="font-semibold text-white">Booking requests couldn&apos;t be loaded</p>
            <p className="mt-2 text-sm text-gray-400">{extractApiError(requests.error)}</p>
            <button
              type="button"
              onClick={() => void requests.refetch()}
              className="mt-5 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-white hover:border-gold/50"
            >
              Try again
            </button>
          </div>
        ) : !data?.items.length ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold/10 text-gold">
              <Car size={24} />
            </div>
            <h3 className="mt-4 font-bold text-white">No requests match this view</h3>
            <p className="mt-2 text-sm text-gray-400">Try another status or search term.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {data.items.map((booking) => (
              <li key={booking.id}>
                <Link
                  href={`/admin/bookings/${booking.id}`}
                  className="group block px-5 py-5 transition-colors hover:bg-surface-raised/40 sm:px-6"
                >
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold tracking-wide text-white">{booking.reference}</span>
                        <BookingStatusPill status={booking.status} courier={booking.type === 'courier'} />
                        {booking.createdByStaff && (
                          <span className="rounded-full border border-purple-400/20 bg-purple-400/10 px-2.5 py-1 text-xs font-medium text-purple-300">
                            Staff-created
                          </span>
                        )}
                      </div>
                      <p className="mt-2 truncate text-sm font-semibold text-gray-200">
                        {booking.pickupLocation || booking.route.originState || 'Pickup not set'}
                        <span className="mx-2 text-gold">→</span>
                        {booking.dropoffLocation || booking.route.destinationState || 'Destination not set'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={13} className="text-gold" /> {formatDate(booking.pickupDate)}
                        </span>
                        {booking.groupSize !== null && (
                          <span className="inline-flex items-center gap-1.5">
                            <Users size={13} className="text-gold" /> {booking.groupSize} passengers
                          </span>
                        )}
                        {(booking.vehicles?.length || booking.vehicleType) && (
                          <span className="inline-flex items-center gap-1.5">
                            <Car size={13} className="text-gold" />
                            {booking.vehicles?.length
                              ? fleetLabel(booking.vehicles)
                              : `${booking.quantity && booking.quantity > 1 ? `${booking.quantity} × ` : ''}${booking.vehicleType?.name}`}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 size={13} className="text-gold" /> Received {formatDate(booking.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 pl-0 xl:w-64 xl:shrink-0 xl:pl-5">
                      <p className="truncate text-sm font-semibold text-white">{booking.customer.name}</p>
                      {booking.customer.phone && (
                        <span className="inline-flex items-center gap-1.5 truncate text-xs text-gray-400">
                          <Phone size={12} className="shrink-0 text-gold" /> {booking.customer.phone}
                        </span>
                      )}
                      {booking.customer.email && (
                        <span className="inline-flex items-center gap-1.5 truncate text-xs text-gray-500">
                          <Mail size={12} className="shrink-0" /> {booking.customer.email}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-5 border-t border-border pt-3 xl:w-56 xl:shrink-0 xl:justify-end xl:border-0 xl:pt-0">
                      <div className="text-left xl:text-right">
                        <p className="text-sm font-bold text-white">
                          {booking.totalAmount > 0 ? formatCurrency(booking.totalAmount / 100) : 'Not quoted'}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {paymentStatusLabel(booking.paymentStatus)}
                          {booking.balanceDue > 0 ? ` · ${formatCurrency(booking.balanceDue / 100)} due` : ''}
                        </p>
                      </div>
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border text-gray-500 transition-colors group-hover:border-gold/30 group-hover:text-gold">
                        <ChevronRight size={17} />
                      </span>
                    </div>
                  </div>
                  {booking.belowTargetMargin && (
                    <p className="mt-3 text-xs font-medium text-orange-300">Review: below target margin</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {data && pageCount > 1 && (
          <div className="flex items-center justify-between border-t border-border px-5 py-4 sm:px-6">
            <span className="text-xs text-gray-500">Page {page} of {pageCount}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCursors((stack) => (stack.length > 1 ? stack.slice(0, -1) : stack))}
                disabled={page <= 1}
                className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-gray-300 hover:border-gold/40 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = data.nextCursor;
                  if (next) setCursors((stack) => [...stack, next]);
                }}
                disabled={!data.nextCursor || requests.isPlaceholderData}
                className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-gray-300 hover:border-gold/40 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

const bar = 'animate-pulse rounded bg-surface-raised';

/** Loading rows laid out like a booking request: trip, customer, then money. */
function RequestsSkeleton() {
  return (
    <ul role="status" aria-label="Loading booking requests" className="divide-y divide-border">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex items-center gap-2">
                <div className={`h-4 w-24 ${bar}`} />
                <div className="h-6 w-20 animate-pulse rounded-full bg-surface-raised" />
              </div>
              <div className={`h-3.5 ${i % 2 ? 'w-2/3' : 'w-1/2'} ${bar}`} />
              <div className="flex flex-wrap gap-4">
                <div className={`h-2.5 w-28 ${bar}`} />
                <div className={`h-2.5 w-20 ${bar}`} />
                <div className={`h-2.5 w-24 ${bar}`} />
              </div>
            </div>
            <div className="space-y-2 xl:w-64 xl:shrink-0 xl:pl-5">
              <div className={`h-3.5 w-32 ${bar}`} />
              <div className={`h-2.5 w-28 ${bar}`} />
              <div className={`h-2.5 w-40 ${bar}`} />
            </div>
            <div className="flex items-center justify-between gap-5 border-t border-border pt-3 xl:w-56 xl:shrink-0 xl:justify-end xl:border-0 xl:pt-0">
              <div className="space-y-2 xl:flex xl:flex-col xl:items-end">
                <div className={`h-3.5 w-24 ${bar}`} />
                <div className={`h-2.5 w-20 ${bar}`} />
              </div>
              <div className="h-9 w-9 animate-pulse rounded-xl bg-surface-raised" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
