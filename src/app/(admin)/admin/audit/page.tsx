'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { endOfDay, format, isSameDay, isToday, isYesterday, startOfDay, startOfMonth, subDays } from 'date-fns';
import { CalendarDays, ChevronDown, Lock, ScrollText, Search, X } from 'lucide-react';
import { DayPicker, type DateRange } from 'react-day-picker';
import 'react-day-picker/style.css';
import { AUDIT_CATEGORIES, getAuditTrail, type AuditCategory, type AuditLine } from '@/lib/api/audit';
import { fleetKeys, listDrivers } from '@/lib/api/fleet';
import { listUsers } from '@/lib/api/users';
import { useAuthStore } from '@/store/auth';

const PAGE_SIZE = 50;
const field =
  'h-10 rounded-lg border border-border bg-surface-raised px-3 text-sm text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none';

const CATEGORY_TONE: Record<string, string> = {
  payments: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  documents: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  chat: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  fleet: 'border-gold/30 bg-gold/10 text-gold',
  bookings: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
  refunds: 'border-red-500/30 bg-red-500/10 text-red-300',
  jobs: 'border-white/15 bg-white/5 text-gray-300',
  users: 'border-pink-500/30 bg-pink-500/10 text-pink-300',
  settings: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
  auth: 'border-white/15 bg-white/5 text-gray-400',
};
const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(AUDIT_CATEGORIES);
CATEGORY_LABEL.fleet = 'Drivers';
CATEGORY_LABEL.documents = 'Documents';
CATEGORY_LABEL.jobs = 'Tasks';

const calendarStyle = {
  '--rdp-accent-color': '#ffaa00',
  '--rdp-accent-background-color': 'rgba(255, 170, 0, 0.14)',
  '--rdp-range_middle-background-color': 'rgba(255, 170, 0, 0.14)',
  '--rdp-range_start-date-background-color': '#ffaa00',
  '--rdp-range_end-date-background-color': '#ffaa00',
  '--rdp-range_start-color': '#000',
  '--rdp-range_end-color': '#000',
  '--rdp-day-height': '2.4rem',
  '--rdp-day-width': '2.4rem',
  '--rdp-day_button-height': '2.2rem',
  '--rdp-day_button-width': '2.2rem',
  '--rdp-today-color': '#ffaa00',
} as CSSProperties;

function rangeLabel(r: DateRange | undefined) {
  if (!r?.from) return 'Any date';
  const to = r.to ?? r.from;
  if (isSameDay(r.from, to)) return isToday(r.from) ? 'Today' : format(r.from, 'd MMM yyyy');
  return r.from.getFullYear() === to.getFullYear()
    ? `${format(r.from, 'd MMM')} – ${format(to, 'd MMM yyyy')}`
    : `${format(r.from, 'd MMM yyyy')} – ${format(to, 'd MMM yyyy')}`;
}

/** One button: the chosen range, a calendar and quick picks. */
function DateRangeFilter({ value, onChange }: { value: DateRange | undefined; onChange: (r: DateRange | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => e.target instanceof Node && !box.current?.contains(e.target) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const today = new Date();
  const pick = (r: DateRange | undefined) => {
    onChange(r);
    setOpen(false);
  };
  const presets: [string, DateRange][] = [
    ['Today', { from: today, to: today }],
    ['Last 7 days', { from: subDays(today, 6), to: today }],
    ['Last 30 days', { from: subDays(today, 29), to: today }],
    ['This month', { from: startOfMonth(today), to: today }],
  ];
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${field} flex w-full items-center gap-2 text-left hover:border-gold/50`}
      >
        <CalendarDays size={15} className="shrink-0 text-gold" />
        <span className={`min-w-0 flex-1 truncate ${value?.from ? 'text-white' : 'text-gray-500'}`}>{rangeLabel(value)}</span>
        <ChevronDown size={14} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="dialog" aria-label="Choose dates" className="absolute right-0 top-full z-50 mt-2 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3 shadow-2xl shadow-black/50 sm:flex-row">
          <div className="flex flex-wrap gap-1 sm:w-32 sm:flex-col">
            {presets.map(([label, r]) => (
              <button key={label} type="button" onClick={() => pick(r)} className="rounded-lg px-3 py-1.5 text-left text-xs font-medium text-gray-300 hover:bg-gold/10 hover:text-gold">
                {label}
              </button>
            ))}
            <button type="button" onClick={() => pick(undefined)} className="rounded-lg px-3 py-1.5 text-left text-xs font-medium text-gray-500 hover:bg-surface-raised hover:text-white">
              Any date
            </button>
          </div>
          <DayPicker
            mode="range"
            selected={value}
            onSelect={(r) => onChange(r)}
            disabled={{ after: today }}
            defaultMonth={value?.from ?? today}
            weekStartsOn={1}
            showOutsideDays
            className="text-gray-300 [&_.rdp-day_button:hover]:bg-gold/10 [&_.rdp-day_button]:rounded-lg [&_.rdp-button_next:hover]:bg-surface-raised [&_.rdp-button_previous:hover]:bg-surface-raised"
            style={calendarStyle}
          />
        </div>
      )}
    </div>
  );
}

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
  const [range, setRange] = useState<DateRange | undefined>();
  const from = range?.from ? startOfDay(range.from).toISOString() : '';
  const to = range?.from ? endOfDay(range.to ?? range.from).toISOString() : '';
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
    from: from || undefined,
    to: to || undefined,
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
    setRange(undefined);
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
        <DateRangeFilter value={range} onChange={setRange} />
        <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-1">
          <p className="truncate text-xs text-gray-500">
            {trail.data ? `${trail.data.total.toLocaleString()} ${trail.data.total === 1 ? 'entry' : 'entries'}` : ' '}
          </p>
          {filtered && (
            <button type="button" onClick={clear} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold text-gray-300 hover:text-white">
              <X size={13} /> Clear filters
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
                  <li key={l.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 px-4 py-3 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto]" title={l.event}>
                    <time dateTime={l.createdAt} className="text-sm leading-6 tabular-nums text-gray-500">
                      {format(new Date(l.createdAt), 'HH:mm')}
                    </time>
                    <div className="min-w-0">
                      <p className="text-sm leading-6 text-gray-200">{l.sentence}</p>
                      {l.booking && (
                        <Link href={`/admin/bookings/${l.booking.id}`} className="mt-0.5 inline-block text-xs font-semibold text-gold hover:underline">
                          Open booking {l.booking.reference}
                        </Link>
                      )}
                    </div>
                    <span
                      className={`col-start-2 mt-1.5 inline-flex h-6 w-fit items-center whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold sm:col-start-3 sm:mt-0 ${CATEGORY_TONE[l.category] ?? CATEGORY_TONE.jobs}`}
                    >
                      {CATEGORY_LABEL[l.category] ?? l.category}
                    </span>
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
                Page {trail.data.page} of {trail.data.totalPages}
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
