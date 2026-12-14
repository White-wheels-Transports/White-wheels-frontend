'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import { Lock, ScrollText, Search, X } from 'lucide-react';
import { AUDIT_CATEGORIES, getAuditTrail, type AuditCategory, type AuditLine } from '@/lib/api/audit';
import { fleetKeys, listDrivers } from '@/lib/api/fleet';
import { listUsers } from '@/lib/api/users';
import { useAuthStore } from '@/store/auth';

const PAGE_SIZE = 50;
const field =
  'h-10 rounded-lg border border-border bg-surface-raised px-3 text-sm text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none';

const CATEGORY_TONE: Record<string, string> = {
  payments: 'bg-emerald-400',
  documents: 'bg-sky-400',
  chat: 'bg-violet-400',
  fleet: 'bg-gold',
  bookings: 'bg-orange-400',
  refunds: 'bg-red-400',
  jobs: 'bg-gray-400',
  users: 'bg-pink-400',
  settings: 'bg-teal-400',
  auth: 'bg-gray-500',
};

function dayLabel(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE d MMMM yyyy');
}

/** Typing in a box shouldn't fire a request per key. */
function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function AuditPage() {
  const role = useAuthStore((s) => s.user?.role);
  const allowed = role === 'admin' || role === 'sub_admin';
  const [booking, setBooking] = useState('');
  const [actorId, setActorId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [category, setCategory] = useState<AuditCategory | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const bookingQ = useDebounced(booking.trim());

  // Any filter change starts again from the newest entries.
  useEffect(() => setPage(1), [bookingQ, actorId, driverId, category, from, to]);

  const q = {
    page,
    limit: PAGE_SIZE,
    booking: bookingQ || undefined,
    actorId: actorId || undefined,
    driverId: driverId || undefined,
    category: category || undefined,
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
  };
  const trail = useQuery({ queryKey: ['audit', q], queryFn: () => getAuditTrail(q), placeholderData: keepPreviousData, enabled: allowed });
  const staff = useQuery({
    queryKey: ['audit', 'staff'],
    enabled: allowed,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const pages = await Promise.all((['admin', 'sub_admin', 'staff'] as const).map((r) => listUsers({ role: r, limit: 100 })));
      return pages.flatMap((p) => p.items).sort((a, b) => a.fullName.localeCompare(b.fullName));
    },
  });
  const drivers = useQuery({ queryKey: fleetKeys.drivers({ includeInactive: true }), queryFn: () => listDrivers({ includeInactive: true }), enabled: allowed });

  const filtered = Boolean(booking || actorId || driverId || category || from || to);
  const clear = () => {
    setBooking('');
    setActorId('');
    setDriverId('');
    setCategory('');
    setFrom('');
    setTo('');
  };

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-border bg-surface p-10 text-center">
        <Lock size={26} className="mx-auto text-gray-500" />
        <p className="mt-3 text-sm text-gray-300">The audit trail is for admins only.</p>
      </div>
    );
  }

  const items = trail.data?.items ?? [];
  const groups: { day: string; lines: AuditLine[] }[] = [];
  for (const line of items) {
    const day = dayLabel(line.createdAt);
    if (groups.at(-1)?.day === day) groups.at(-1)!.lines.push(line);
    else groups.push({ day, lines: [line] });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white">Audit trail</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-400">
          <Lock size={13} /> Everything staff and the system did, newest first. Entries can never be edited or deleted.
        </p>
      </div>

      <div className="grid gap-2 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={booking} onChange={(e) => setBooking(e.target.value)} placeholder="Booking reference" aria-label="Booking reference" className={`${field} w-full pl-8 uppercase placeholder:normal-case`} />
        </label>
        <select aria-label="Staff member" value={actorId} onChange={(e) => setActorId(e.target.value)} className={field}>
          <option value="">Anyone (staff or system)</option>
          {staff.data?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName} · {u.role.replace('_', ' ')}
            </option>
          ))}
        </select>
        <select aria-label="Driver" value={driverId} onChange={(e) => setDriverId(e.target.value)} className={field}>
          <option value="">Any driver</option>
          {drivers.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as AuditCategory | '')} className={field}>
          <option value="">All activity (except sign-ins)</option>
          {AUDIT_CATEGORIES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-2">
          <input type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${field} min-w-0 flex-1`} />
          <span className="text-xs text-gray-500">to</span>
          <input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${field} min-w-0 flex-1`} />
          {filtered && (
            <button type="button" onClick={clear} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-gray-300 hover:text-white">
              <X size={13} /> Clear
            </button>
          )}
        </div>
      </div>

      {trail.isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-surface" />
      ) : trail.isError ? (
        <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">Couldn&apos;t load the audit trail. Try again.</p>
      ) : !items.length ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center">
          <ScrollText size={28} className="mx-auto text-gray-600" />
          <p className="mt-3 text-sm text-gray-400">{filtered ? 'Nothing matches these filters.' : 'No activity yet.'}</p>
        </div>
      ) : (
        <div className={`space-y-5 transition-opacity ${trail.isFetching ? 'opacity-60' : ''}`}>
          {groups.map((g) => (
            <section key={g.day}>
              <h2 className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.15em] text-gray-500">{g.day}</h2>
              <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                {g.lines.map((l) => (
                  <li key={l.id} className="flex gap-3 px-4 py-3">
                    <span className="w-12 shrink-0 pt-0.5 font-mono text-xs text-gray-500">{format(new Date(l.createdAt), 'HH:mm')}</span>
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${CATEGORY_TONE[l.category] ?? 'bg-gray-500'}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-6 text-gray-200">{l.sentence}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-gray-500">
                        <span>{l.actor ? l.actor.name : 'System'}</span>
                        {l.booking && (
                          <Link href={`/admin/bookings/${l.booking.id}`} className="font-semibold text-gold hover:underline">
                            {l.booking.reference}
                          </Link>
                        )}
                        <span className="font-mono">{l.event}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          {trail.data && trail.data.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-4 py-2 text-gray-300 disabled:opacity-40">
                Newer
              </button>
              <span className="text-xs text-gray-500">
                Page {trail.data.page} of {trail.data.totalPages} · {trail.data.total.toLocaleString()} entries
              </span>
              <button type="button" disabled={page >= trail.data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-4 py-2 text-gray-300 disabled:opacity-40">
                Older
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
