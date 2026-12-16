'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { format } from 'date-fns';
import { AlertTriangle, Car, CheckCircle2, History, Loader2, Phone, RefreshCw, Trash2, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import {
  assignDriver,
  completeTrip,
  fleetKeys,
  getBookingAssignments,
  listDrivers,
  listFleetVehicles,
  RELEASE_LABEL,
  removeAssignment,
  type Assignment,
  type AssignmentConflict,
} from '@/lib/api/fleet';
import type { VehicleLine } from '@/types/booking';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';

const CAN_ASSIGN: readonly string[] = ['partially_paid', 'confirmed', 'in_progress'];
const CAN_COMPLETE: readonly string[] = ['confirmed', 'in_progress'];
const when = (iso: string) => format(new Date(iso), 'd MMM, HH:mm');
const field =
  'h-10 w-full rounded-lg border border-border bg-surface-raised px-3 text-sm text-white focus:border-gold/60 focus:outline-none';
const pick = 'h-10 rounded-lg bg-surface-raised';

function conflictsOf(error: unknown): AssignmentConflict[] {
  if (!isAxiosError(error)) return [];
  const body = error.response?.data as { error?: { code?: string; details?: { conflicts?: AssignmentConflict[] } } } | undefined;
  return body?.error?.code === 'ASSIGNMENT_CONFLICT' ? (body.error.details?.conflicts ?? []) : [];
}

/** Staff: put drivers and vehicles on a paid booking, change them, and close the trip (or mark a parcel delivered). */
export function AssignmentPanel({ bookingId, status, lines, courier = false }: { bookingId: string; status: string; lines: VehicleLine[]; courier?: boolean }) {
  const job = courier ? 'courier order' : 'trip';
  const qc = useQueryClient();
  const data = useQuery({ queryKey: fleetKeys.booking(bookingId), queryFn: () => getBookingAssignments(bookingId) });
  const canAssign = CAN_ASSIGN.includes(status);
  const [replacing, setReplacing] = useState<Assignment | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [note, setNote] = useState('');

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['fleet'] });
    void qc.invalidateQueries({ queryKey: ['admin-booking', bookingId] });
  };

  const remove = useMutation({
    mutationFn: (a: Assignment) => removeAssignment(bookingId, a.id),
    onSuccess: () => {
      toast.success('Driver removed. The customer has been told.');
      refresh();
    },
    onError: (e) => toast.error(extractApiError(e)),
  });
  const complete = useMutation({
    mutationFn: () => completeTrip(bookingId, note.trim() || undefined),
    onSuccess: () => {
      toast.success(courier ? 'Marked delivered. The driver and vehicle are free again.' : 'Trip marked completed. Drivers and vehicles are free again.');
      setCompleting(false);
      refresh();
    },
    onError: (e) => toast.error(extractApiError(e)),
  });

  const active = data.data?.active ?? [];
  const history = data.data?.history ?? [];
  const needed = data.data?.needed ?? 0;
  const full = active.length >= needed && needed > 0;

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-white">
            <Car size={16} className="text-gold" /> Driver &amp; vehicle
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {needed ? `${active.length} of ${needed} vehicle${needed === 1 ? '' : 's'} assigned` : 'Assign once the booking is paid'}
          </p>
        </div>
        <button type="button" onClick={() => void data.refetch()} aria-label="Refresh assignments" className="text-gray-500 hover:text-gold">
          <RefreshCw size={15} />
        </button>
      </div>

      {data.isLoading ? (
        <div role="status" aria-label="Loading assignments" className="mt-4 rounded-xl border border-border bg-surface-raised/40 p-3">
          <div className="flex items-start gap-3">
            <Skeleton variant="circular" className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton variant="text" className="w-32" />
              <Skeleton variant="text" className="h-3 w-24" />
              <Skeleton variant="text" className="h-3 w-44 max-w-full" />
              <Skeleton variant="text" className="h-2.5 w-52 max-w-full" />
            </div>
          </div>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <ul className="mt-4 space-y-2">
              {active.map((a) => (
                <li key={a.id} className={`rounded-xl border p-3 ${replacing?.id === a.id ? 'border-gold/60 bg-gold/5' : 'border-border bg-surface-raised/40'}`}>
                  <div className="flex items-start gap-3">
                    <UserRound size={16} className="mt-0.5 shrink-0 text-gold" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold text-white">{a.driver.name}</p>
                      <p className="flex items-center gap-1 text-xs text-gray-400">
                        <Phone size={11} /> {a.driver.phone}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        <span className="font-mono font-semibold tracking-wider text-gray-200">{a.vehicle.plate}</span> · {a.vehicle.colour}{' '}
                        {a.vehicle.model ?? a.vehicle.typeName}
                      </p>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Held {when(a.windowStart)} → {when(a.windowEnd)}
                      </p>
                    </div>
                  </div>
                  {canAssign && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setReplacing(replacing?.id === a.id ? null : a)}
                        className="flex-1 rounded-lg border border-border py-1.5 text-xs font-semibold text-gray-300 hover:text-white"
                      >
                        {replacing?.id === a.id ? 'Keep' : 'Change'}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.confirm(`Remove ${a.driver.name} from this ${job}? The customer will be told.`) && remove.mutate(a)}
                        disabled={remove.isPending}
                        aria-label={`Remove ${a.driver.name}`}
                        className="rounded-lg border border-red-500/30 px-3 py-1.5 text-red-300 hover:bg-red-500/10"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canAssign && (replacing || !full) && (
            <AssignForm
              key={replacing?.id ?? 'new'}
              bookingId={bookingId}
              lines={lines}
              replacing={replacing}
              onDone={() => {
                setReplacing(null);
                refresh();
              }}
            />
          )}

          {!canAssign && active.length === 0 && (
            <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-xs text-gray-500">
              {['completed', 'cancelled', 'expired'].includes(status)
                ? `This ${job} is closed.`
                : 'Drivers can be assigned once the customer has paid at least the deposit.'}
            </p>
          )}

          {CAN_COMPLETE.includes(status) &&
            (completing ? (
              <div className="mt-4 space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                <p className="text-xs text-gray-300">{courier ? 'Parcel handed to the receiver? The driver and vehicle become free for other jobs.' : 'Close this trip? Its drivers and vehicles become free for other bookings.'}</p>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Note (optional)" className={field} />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setCompleting(false)} className="flex-1 rounded-lg border border-border py-2 text-xs font-semibold text-gray-300">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => complete.mutate()}
                    disabled={complete.isPending}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-black disabled:opacity-60"
                  >
                    {complete.isPending && <Loader2 size={12} className="animate-spin" />} {courier ? 'Mark delivered' : 'Mark completed'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCompleting(true)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10"
              >
                <CheckCircle2 size={15} /> {courier ? 'Mark delivered' : 'Mark trip completed'}
              </button>
            ))}

          {history.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <button type="button" onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-white">
                <History size={13} /> {showHistory ? 'Hide' : 'Show'} earlier assignments ({history.length})
              </button>
              {showHistory && (
                <ul className="mt-2 space-y-1.5">
                  {history.map((a) => (
                    <li key={a.id} className="text-xs text-gray-500">
                      <span className="text-gray-300">{a.driver.name}</span> · <span className="font-mono">{a.vehicle.plate}</span> ·{' '}
                      {RELEASE_LABEL[a.releaseReason ?? ''] ?? a.releaseReason ?? 'Released'}
                      {a.releasedAt && ` · ${when(a.releasedAt)}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function AssignForm({
  bookingId,
  lines,
  replacing,
  onDone,
}: {
  bookingId: string;
  lines: VehicleLine[];
  replacing: Assignment | null;
  onDone: () => void;
}) {
  const [typeSlug, setTypeSlug] = useState(replacing?.vehicle.typeSlug ?? lines[0]?.slug ?? '');
  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState(replacing?.vehicle.id ?? '');
  const [conflicts, setConflicts] = useState<AssignmentConflict[]>([]);
  const drivers = useQuery({ queryKey: fleetKeys.drivers(), queryFn: () => listDrivers() });
  // Courier orders have no vehicle lines: any vehicle in the fleet can carry a parcel.
  const anyType = lines.length === 0;
  const vq = { vehicleType: typeSlug || undefined };
  const vehicles = useQuery({ queryKey: fleetKeys.vehicles(vq), queryFn: () => listFleetVehicles(vq), enabled: anyType || Boolean(typeSlug) });
  const driverName = useMemo(() => new Map((drivers.data ?? []).map((d) => [d.id, d.name])), [drivers.data]);

  const assign = useMutation({
    mutationFn: () => assignDriver(bookingId, { driverId, vehicleId, replaceId: replacing?.id }),
    onSuccess: (a) => {
      toast.success(`${a.driver.name} assigned. The customer has been sent the details.`);
      onDone();
    },
    onError: (e) => {
      const found = conflictsOf(e);
      setConflicts(found);
      if (!found.length) toast.error(extractApiError(e));
    },
  });

  return (
    <form
      className="mt-4 space-y-2 rounded-xl border border-dashed border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setConflicts([]);
        assign.mutate();
      }}
    >
      <p className="text-xs font-semibold text-gray-300">{replacing ? `Replace ${replacing.driver.name}` : 'Assign a driver'}</p>
      {lines.length > 1 && !replacing && (
        <Select
          ariaLabel="Vehicle type"
          value={typeSlug}
          onChange={(slug) => {
            setTypeSlug(slug);
            setVehicleId('');
          }}
          className={pick}
          options={lines.map((l) => ({ value: l.slug, label: l.name }))}
        />
      )}
      <Select
        ariaLabel="Driver"
        required
        value={driverId}
        onChange={setDriverId}
        className={pick}
        placeholder={drivers.isLoading ? 'Loading drivers…' : drivers.data?.length ? 'Choose a driver…' : 'No drivers yet (add them under Drivers & vehicles)'}
        searchPlaceholder="Search drivers"
        options={(drivers.data ?? []).map((d) => ({ value: d.id, label: d.name, hint: d.phone }))}
      />
      <Select
        ariaLabel="Vehicle"
        required
        value={vehicleId}
        onChange={setVehicleId}
        className={pick}
        placeholder={vehicles.isLoading ? 'Loading vehicles…' : vehicles.data?.length ? 'Choose a vehicle…' : anyType ? 'No vehicles yet' : 'No vehicles of this type yet'}
        searchPlaceholder="Search plates"
        options={(vehicles.data ?? []).map((v) => ({ value: v.id, label: v.plate, hint: [v.colour, v.model ?? (anyType ? v.vehicleTypeName : null)].filter(Boolean).join(' ') }))}
      />

      {conflicts.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle size={13} /> Already booked at an overlapping time
          </p>
          <ul className="mt-1.5 space-y-1">
            {conflicts.map((c, i) => (
              <li key={`${c.bookingId}-${c.resource}-${i}`}>
                {c.resource === 'driver' ? (driverName.get(driverId) ?? 'This driver') : 'This vehicle'} is on {c.serviceType === 'courier' ? 'courier order' : 'ride'}{' '}
                <Link href={`/admin/bookings/${c.bookingId}`} className="font-semibold underline">
                  {c.bookingReference}
                </Link>{' '}
                ({when(c.windowStart)} → {when(c.windowEnd)}).
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-red-300/80">Pick someone or something else, or change the other job first.</p>
        </div>
      )}

      <button
        type="submit"
        disabled={assign.isPending || !driverId || !vehicleId}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gold py-2 text-sm font-bold text-black disabled:opacity-50"
      >
        {assign.isPending && <Loader2 size={14} className="animate-spin" />}
        {replacing ? 'Change driver' : 'Assign'}
      </button>
    </form>
  );
}
