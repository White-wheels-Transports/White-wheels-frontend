'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { extractApiError } from '@/lib/api/client';
import { createPassenger, deletePassenger, listPassengers, updatePassenger, type PassengerInput, type SavedPassenger } from '@/lib/api/passengers';
import { toE164 } from '@/lib/api/courier';

const EMPTY_FORM = { fullName: '', email: '', phone: '' };
type PassengerForm = typeof EMPTY_FORM;

export default function SavedPassengersPage() {
  const client = useQueryClient();
  const [form, setForm] = useState<PassengerForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const passengers = useQuery({ queryKey: ['saved-passengers'], queryFn: listPassengers });
  const refresh = () => void client.invalidateQueries({ queryKey: ['saved-passengers'] });

  const save = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: PassengerInput }) => (
      id ? updatePassenger(id, input) : createPassenger(input)
    ),
    onSuccess: () => {
      toast.success(editingId ? 'Passenger updated' : 'Passenger saved');
      setForm(EMPTY_FORM);
      setEditingId(null);
      refresh();
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const remove = useMutation({
    mutationFn: deletePassenger,
    onSuccess: () => { toast.success('Saved passenger removed'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });

  function edit(passenger: SavedPassenger) {
    setEditingId(passenger.id);
    setForm({ fullName: passenger.fullName, email: passenger.email ?? '', phone: passenger.phone ?? '' });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const phone = form.phone.trim() ? toE164(form.phone) : null;
    if (form.phone.trim() && !phone) {
      toast.error('Enter a valid phone number, e.g. 0801 234 5678');
      return;
    }
    const input: PassengerInput = {
      fullName: form.fullName.trim(),
      ...(form.email.trim() ? { email: form.email.trim().toLowerCase() } : {}),
      ...(phone ? { phone } : {}),
    };
    save.mutate({ id: editingId, input });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Travel details</p>
        <h1 className="mt-2 text-3xl font-black text-white">Saved passengers</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
          Keep traveller contact details ready for your next booking. A copy is attached when you use a saved passenger; edits here won&apos;t change existing bookings.
        </p>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <form onSubmit={submit} className="h-fit space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><Plus size={18} /></span>
            <div>
              <h2 className="font-bold text-white">{editingId ? 'Edit passenger' : 'Add a passenger'}</h2>
              <p className="mt-0.5 text-xs text-gray-500">Maximum 200 saved profiles.</p>
            </div>
          </div>
          <Input label="Full name *" value={form.fullName} onChange={(event) => setForm((value) => ({ ...value, fullName: event.target.value }))} required minLength={2} maxLength={100} />
          <Input label="Email (optional)" type="email" value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} maxLength={254} />
          <Input label="Phone (optional)" type="tel" inputMode="tel" placeholder="0801 234 5678" value={form.phone} onChange={(event) => setForm((value) => ({ ...value, phone: event.target.value }))} />
          <div className="flex gap-2">
            <Button type="submit" isLoading={save.isPending}>{editingId ? 'Save changes' : 'Save passenger'}</Button>
            {editingId && <Button type="button" variant="outline" onClick={() => { setEditingId(null); setForm(EMPTY_FORM); }}>Cancel</Button>}
          </div>
        </form>

        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-400/10 text-blue-300"><UsersRound size={18} /></span>
            <div>
              <h2 className="font-bold text-white">Your passenger list</h2>
              {passengers.data ? (
                <p className="mt-0.5 text-xs text-gray-500">{passengers.data.length} saved</p>
              ) : (
                <div className="mt-1.5 h-2.5 w-14 animate-pulse rounded bg-surface-raised/70" />
              )}
            </div>
          </div>
          {passengers.isPending ? (
            <ul aria-label="Loading passengers" role="status" className="mt-4 divide-y divide-border">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-4">
                  <div className="space-y-2">
                    <div className={`h-3.5 animate-pulse rounded bg-surface-raised ${i % 2 ? 'w-32' : 'w-40'}`} />
                    <div className="h-2.5 w-48 animate-pulse rounded bg-surface-raised/70" />
                  </div>
                  <div className="flex gap-1">
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-surface-raised" />
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-surface-raised" />
                  </div>
                </li>
              ))}
            </ul>
          ) : passengers.isError ? (
            <p role="alert" className="mt-4 text-sm text-red-200">Couldn&apos;t load passengers: {extractApiError(passengers.error)}</p>
          ) : !passengers.data.length ? (
            <div className="mt-5 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-gray-500">No saved passengers yet.</div>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {passengers.data.map((passenger) => (
                <li key={passenger.id} className="flex items-center justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{passenger.fullName}</p>
                    <p className="mt-1 truncate text-xs text-gray-500">{passenger.email || 'No email'}{passenger.phone ? ` · ${passenger.phone}` : ''}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => edit(passenger)} aria-label={`Edit ${passenger.fullName}`} className="rounded-lg border border-border p-2 text-gray-300 hover:text-gold"><Pencil size={14} /></button>
                    <button type="button" onClick={() => { if (window.confirm(`Remove ${passenger.fullName} from saved passengers?`)) remove.mutate(passenger.id); }} aria-label={`Delete ${passenger.fullName}`} className="rounded-lg border border-red-400/20 p-2 text-red-300"><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>
    </div>
  );
}
