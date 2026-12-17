'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, Loader2, Pencil, Phone, Plus, Search, UserRound, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import { useDebounced } from '@/hooks/useDebounced';
import {
  createDriver,
  createFleetVehicle,
  fleetKeys,
  listDrivers,
  listFleetVehicles,
  updateDriver,
  updateFleetVehicle,
  type Driver,
  type FleetVehicle,
} from '@/lib/api/fleet';
import { listAdminVehicleTypes } from '@/lib/api/vehicle-types';
import { Select } from '@/components/ui/Select';

type Tab = 'drivers' | 'vehicles';
const input =
  'h-10 w-full rounded-lg border border-border bg-surface-raised px-3 text-sm text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none';

export default function DriversPage() {
  const [tab, setTab] = useState<Tab>('drivers');
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white">Drivers &amp; vehicles</h1>
        <p className="mt-1 text-sm text-gray-400">
          The people and the actual vehicles you put on trips. Assign them from a booking once it&apos;s paid.
        </p>
      </div>
      <div className="flex gap-1 rounded-xl border border-border bg-surface p-1 text-sm">
        {(
          [
            ['drivers', 'Drivers'],
            ['vehicles', 'Vehicles'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`flex-1 rounded-lg px-3 py-2 font-semibold transition-colors ${tab === value ? 'bg-gold text-black' : 'text-gray-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'drivers' ? <Drivers /> : <Vehicles />}
    </div>
  );
}

function Toolbar({
  search,
  setSearch,
  inactive,
  setInactive,
  placeholder,
  onAdd,
  addLabel,
}: {
  search: string;
  setSearch: (v: string) => void;
  inactive: boolean;
  setInactive: (v: boolean) => void;
  placeholder: string;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-[220px] flex-1">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${input} pl-8`} />
      </label>
      <label className="flex items-center gap-2 text-xs text-gray-400">
        <input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} className="accent-[#FFAA00]" />
        Show inactive
      </label>
      <button type="button" onClick={onAdd} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-gold px-4 text-sm font-bold text-black">
        <Plus size={15} /> {addLabel}
      </button>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:text-white">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-gray-300">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-gray-500">{hint}</span>}
    </label>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Car; text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center">
      <Icon size={28} className="mx-auto text-gray-600" />
      <p className="mt-3 text-sm text-gray-400">{text}</p>
    </div>
  );
}

// ------------------------------------------------------------------ drivers

function Drivers() {
  const [search, setSearch] = useState('');
  const [inactive, setInactive] = useState(false);
  const [editing, setEditing] = useState<Driver | 'new' | null>(null);
  const q = { search: useDebounced(search.trim()) || undefined, includeInactive: inactive || undefined };
  const drivers = useQuery({ queryKey: fleetKeys.drivers(q), queryFn: () => listDrivers(q) });
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: (d: Driver) => updateDriver(d.id, { active: !d.active }),
    onSuccess: (d) => {
      toast.success(d.active ? `${d.name} is available again` : `${d.name} won't be offered for new trips`);
      void qc.invalidateQueries({ queryKey: ['fleet'] });
    },
    onError: (e) => toast.error(extractApiError(e)),
  });

  return (
    <div className="space-y-3">
      <Toolbar search={search} setSearch={setSearch} inactive={inactive} setInactive={setInactive} placeholder="Search name or phone" onAdd={() => setEditing('new')} addLabel="Add driver" />
      {drivers.isLoading ? (
        <RosterSkeleton label="Loading drivers" />
      ) : !drivers.data?.length ? (
        <Empty icon={UserRound} text={search ? 'No driver matches that search.' : 'No drivers yet. Add your first driver to start assigning trips.'} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {drivers.data.map((d) => (
            <li key={d.id} className={`flex items-center gap-3 px-4 py-3 ${d.active ? '' : 'opacity-60'}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                <UserRound size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {d.name} {!d.active && <span className="ml-1 text-[11px] font-bold uppercase text-gray-500">Inactive</span>}
                </p>
                <p className="flex items-center gap-1 text-xs text-gray-400">
                  <Phone size={11} /> {d.phone}
                  {d.notes && <span className="truncate text-gray-500"> · {d.notes}</span>}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(d)} aria-label={`Edit ${d.name}`} className="rounded-lg p-2 text-gray-400 hover:bg-surface-raised hover:text-white">
                <Pencil size={15} />
              </button>
              <button
                type="button"
                onClick={() => toggle.mutate(d)}
                disabled={toggle.isPending}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-gray-300 hover:text-white"
              >
                {d.active ? 'Deactivate' : 'Reactivate'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <DriverForm driver={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function DriverForm({ driver, onClose }: { driver: Driver | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: driver?.name ?? '', phone: driver?.phone ?? '+234', notes: driver?.notes ?? '' });
  const save = useMutation({
    mutationFn: () => {
      const body = { name: form.name.trim(), phone: form.phone.replace(/\s+/g, ''), notes: form.notes.trim() || undefined };
      return driver ? updateDriver(driver.id, body) : createDriver(body);
    },
    onSuccess: (d) => {
      toast.success(driver ? 'Driver updated' : `${d.name} added`);
      void qc.invalidateQueries({ queryKey: ['fleet'] });
      onClose();
    },
    onError: (e) => toast.error(extractApiError(e)),
  });
  return (
    <Modal title={driver ? 'Edit driver' : 'Add driver'} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label="Full name">
          <input required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} />
        </Field>
        <Field label="Phone" hint="Shown to the customer once assigned. International format, e.g. +2348031234567.">
          <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" className={input} />
        </Field>
        <Field label="Notes (staff only)" hint="Licence, languages, routes they know…">
          <textarea maxLength={500} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={`${input} h-auto py-2`} />
        </Field>
        <SaveButton pending={save.isPending} label={driver ? 'Save changes' : 'Add driver'} />
      </form>
    </Modal>
  );
}

function SaveButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <button type="submit" disabled={pending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold py-2.5 text-sm font-bold text-black disabled:opacity-60">
      {pending && <Loader2 size={15} className="animate-spin" />} {label}
    </button>
  );
}

// ------------------------------------------------------------------ vehicles

function Vehicles() {
  const [search, setSearch] = useState('');
  const [inactive, setInactive] = useState(false);
  const [editing, setEditing] = useState<FleetVehicle | 'new' | null>(null);
  const q = { search: useDebounced(search.trim()) || undefined, includeInactive: inactive || undefined };
  const vehicles = useQuery({ queryKey: fleetKeys.vehicles(q), queryFn: () => listFleetVehicles(q) });
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: (v: FleetVehicle) => updateFleetVehicle(v.id, { active: !v.active }),
    onSuccess: (v) => {
      toast.success(v.active ? `${v.plate} is back in service` : `${v.plate} taken out of service`);
      void qc.invalidateQueries({ queryKey: ['fleet'] });
    },
    onError: (e) => toast.error(extractApiError(e)),
  });

  return (
    <div className="space-y-3">
      <Toolbar search={search} setSearch={setSearch} inactive={inactive} setInactive={setInactive} placeholder="Search plate, model or colour" onAdd={() => setEditing('new')} addLabel="Add vehicle" />
      {vehicles.isLoading ? (
        <RosterSkeleton label="Loading vehicles" />
      ) : !vehicles.data?.length ? (
        <Empty icon={Car} text={search ? 'No vehicle matches that search.' : 'No vehicles yet. Add the vehicles you own or hire, by plate number.'} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {vehicles.data.map((v) => (
            <li key={v.id} className={`flex items-center gap-3 px-4 py-3 ${v.active ? '' : 'opacity-60'}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                <Car size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  <span className="font-mono tracking-wider">{v.plate}</span>
                  {!v.active && <span className="ml-2 text-[11px] font-bold uppercase text-gray-500">Out of service</span>}
                </p>
                <p className="truncate text-xs text-gray-400">
                  {v.colour} {v.model ?? ''} · {v.vehicleTypeName}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(v)} aria-label={`Edit ${v.plate}`} className="rounded-lg p-2 text-gray-400 hover:bg-surface-raised hover:text-white">
                <Pencil size={15} />
              </button>
              <button
                type="button"
                onClick={() => toggle.mutate(v)}
                disabled={toggle.isPending}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-gray-300 hover:text-white"
              >
                {v.active ? 'Take out of service' : 'Back in service'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <VehicleForm vehicle={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VehicleForm({ vehicle, onClose }: { vehicle: FleetVehicle | null; onClose: () => void }) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ['admin-vehicle-types'], queryFn: listAdminVehicleTypes, enabled: !vehicle });
  const [form, setForm] = useState({
    vehicleType: vehicle?.vehicleTypeSlug ?? '',
    model: vehicle?.model ?? '',
    colour: vehicle?.colour ?? '',
    plate: vehicle?.plate ?? '',
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { model: form.model.trim() || undefined, colour: form.colour.trim(), plate: form.plate.trim() };
      return vehicle ? updateFleetVehicle(vehicle.id, body) : createFleetVehicle({ ...body, vehicleType: form.vehicleType });
    },
    onSuccess: (v) => {
      toast.success(vehicle ? 'Vehicle updated' : `${v.plate} added`);
      void qc.invalidateQueries({ queryKey: ['fleet'] });
      onClose();
    },
    onError: (e) => toast.error(extractApiError(e)),
  });
  return (
    <Modal title={vehicle ? `Edit ${vehicle.plate}` : 'Add vehicle'} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {vehicle ? (
          <p className="rounded-lg bg-surface-raised px-3 py-2 text-xs text-gray-400">
            Type: <span className="font-semibold text-white">{vehicle.vehicleTypeName}</span> (can&apos;t be changed)
          </p>
        ) : (
          <Field label="Vehicle type" hint="Which of your bookable vehicle types this is.">
            <Select
              required
              ariaLabel="Vehicle type"
              placeholder="Choose a type…"
              value={form.vehicleType}
              onChange={(vehicleType) => setForm({ ...form, vehicleType })}
              className="h-10 rounded-lg bg-surface-raised"
              options={(types.data ?? []).map((t) => ({ value: t.slug, label: t.name }))}
            />
          </Field>
        )}
        <Field label="Plate number">
          <input required value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })} placeholder="LND 123 AB" className={`${input} font-mono tracking-wider`} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Colour">
            <input required minLength={2} maxLength={40} value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} placeholder="White" className={input} />
          </Field>
          <Field label="Model (optional)">
            <input maxLength={100} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Toyota Hiace 2019" className={input} />
          </Field>
        </div>
        <SaveButton pending={save.isPending} label={vehicle ? 'Save changes' : 'Add vehicle'} />
      </form>
    </Modal>
  );
}

/** Loading rows shaped like a driver or vehicle row: round icon, two lines, edit and status buttons. */
function RosterSkeleton({ label }: { label: string }) {
  return (
    <ul role="status" aria-label={label} className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3">
          <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-surface-raised" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className={`h-3.5 animate-pulse rounded bg-surface-raised ${i % 2 ? 'w-36' : 'w-28'}`} />
            <div className="h-2.5 w-44 max-w-full animate-pulse rounded bg-surface-raised/70" />
          </div>
          <span className="h-8 w-8 animate-pulse rounded-lg bg-surface-raised/70" />
          <span className="h-7 w-24 animate-pulse rounded-lg bg-surface-raised" />
        </li>
      ))}
    </ul>
  );
}
