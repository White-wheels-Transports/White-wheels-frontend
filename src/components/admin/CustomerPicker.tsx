'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search, UserRound, UserPlus, X } from 'lucide-react';
import { searchCustomers, type CustomerMatch } from '@/lib/api/bookings';
import { cn } from '@/lib/utils';

export type BookFor =
  | { kind: 'account'; customer: CustomerMatch | null }
  | { kind: 'walk_in'; fullName: string; phone: string; email: string };

/**
 * Who a staff booking is for. Default: a customer's own account, so the
 * booking shows in their app with what's left to do (review, pay). Walk-in is
 * for people without an account.
 */
export function CustomerPicker({ value, onChange }: { value: BookFor; onChange: (next: BookFor) => void }) {
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(t);
  }, [term]);

  const results = useQuery({
    queryKey: ['admin-customers', debounced],
    queryFn: () => searchCustomers(debounced),
    enabled: value.kind === 'account' && !value.customer && debounced.length >= 2,
    staleTime: 30_000,
  });

  const tab = (kind: BookFor['kind'], label: string, Icon: typeof UserRound) => (
    <button
      type="button"
      role="tab"
      aria-selected={value.kind === kind}
      onClick={() => onChange(kind === 'account' ? { kind, customer: null } : { kind, fullName: '', phone: '', email: '' })}
      className={cn(
        'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:flex-none',
        value.kind === kind ? 'bg-gold text-black' : 'text-gray-400 hover:text-white',
      )}
    >
      <Icon size={15} /> {label}
    </button>
  );

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Who is this booking for?" className="flex gap-1 rounded-xl border border-border bg-surface-raised p-1 sm:w-fit">
        {tab('account', 'Customer account', UserRound)}
        {tab('walk_in', 'Walk-in (no account)', UserPlus)}
      </div>

      {value.kind === 'account' &&
        (value.customer ? (
          <div className="flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/5 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold text-black">
              <Check size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{value.customer.fullName}</p>
              <p className="truncate text-xs text-gray-400">
                {value.customer.email}
                {value.customer.phone ? ` · ${value.customer.phone}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChange({ kind: 'account', customer: null })}
              aria-label="Choose a different customer"
              className="rounded-lg p-2 text-gray-400 hover:bg-surface-raised hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className="relative">
            <label className="relative block">
              <span className="sr-only">Search customers</span>
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search by name, email or phone"
                autoComplete="off"
                className="h-[46px] w-full rounded-lg border border-border bg-surface-raised pl-9 pr-3 text-[16px] text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none sm:text-sm"
              />
            </label>
            {debounced.length >= 2 && (
              <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-surface shadow-2xl">
                {results.isFetching && !results.data && <li className="px-4 py-3 text-sm text-gray-500">Searching…</li>}
                {results.data?.length === 0 && (
                  <li className="px-4 py-3 text-sm text-gray-500">
                    No customer found. Check the spelling, or use Walk-in if they don&apos;t have an account.
                  </li>
                )}
                {results.data?.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange({ kind: 'account', customer: c });
                        setTerm('');
                      }}
                      className="block w-full px-4 py-2.5 text-left hover:bg-surface-raised"
                    >
                      <span className="block truncate text-sm font-semibold text-white">{c.fullName}</span>
                      <span className="block truncate text-xs text-gray-500">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1.5 text-xs text-gray-500">
              The booking will appear in their account, with what&apos;s left for them to do.
            </p>
          </div>
        ))}

      {value.kind === 'walk_in' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-400">
            Customer name
            <input
              required
              minLength={2}
              maxLength={100}
              value={value.fullName}
              onChange={(e) => onChange({ ...value, fullName: e.target.value })}
              className="mt-1.5 block h-[46px] w-full rounded-lg border border-border bg-surface-raised px-3 text-[16px] text-white focus:border-gold/60 focus:outline-none sm:text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-400">
            Customer phone
            <input
              required
              inputMode="tel"
              placeholder="+2348012345678"
              value={value.phone}
              onChange={(e) => onChange({ ...value, phone: e.target.value })}
              className="mt-1.5 block h-[46px] w-full rounded-lg border border-border bg-surface-raised px-3 text-[16px] text-white placeholder:text-gray-600 focus:border-gold/60 focus:outline-none sm:text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-400 sm:col-span-2">
            Customer email <span className="font-normal text-gray-600">(optional: their receipts and invoice are emailed here)</span>
            <input
              type="email"
              inputMode="email"
              autoComplete="off"
              maxLength={254}
              placeholder="name@example.com"
              value={value.email}
              onChange={(e) => onChange({ ...value, email: e.target.value })}
              className="mt-1.5 block h-[46px] w-full rounded-lg border border-border bg-surface-raised px-3 text-[16px] text-white placeholder:text-gray-600 focus:border-gold/60 focus:outline-none sm:text-sm"
            />
          </label>
        </div>
      )}
    </div>
  );
}
