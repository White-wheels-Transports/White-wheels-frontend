'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import { StateSelect } from '@/components/ui/StateSelect';
import { formatCurrency } from '@/lib/utils';
import {
  listPricingRules,
  listStateDistances,
  listStates,
  savePricingRule,
  saveStateDistance,
  type PricingRule,
  type PricingRuleInput,
} from '@/lib/api/pricing';
import { useAuthStore } from '@/store/auth';
import { Table, TableCard, TableMessage, TBody, Td, Th, THead, Tr } from '@/components/ui/DataTable';

type RateDraft = Record<string, string>;
const RATE_FIELDS: { key: keyof PricingRuleInput; label: string; step?: string; max?: string }[] = [
  { key: 'baseRatePerDayWithinRegionKobo', label: 'Daily rate · within region (kobo)' },
  { key: 'baseRatePerDayOutstationKobo', label: 'Daily rate · outstation (kobo)' },
  { key: 'perKmRateKobo', label: 'Per km (kobo)' },
  { key: 'overtimePerHourKobo', label: 'Overtime / hour (kobo)' },
  { key: 'outOfRegionSurchargeKobo', label: 'Out-of-region surcharge (kobo)' },
  { key: 'kmPerLitre', label: 'Fuel efficiency (km/L)', step: '0.1' },
];

function draftFromRule(rule?: PricingRule): RateDraft {
  if (!rule?.configured) return {};
  return {
    baseRatePerDayWithinRegionKobo: String(rule.baseRatePerDayWithinRegionKobo),
    baseRatePerDayOutstationKobo: String(rule.baseRatePerDayOutstationKobo),
    perKmRateKobo: String(rule.perKmRateKobo),
    overtimePerHourKobo: String(rule.overtimePerHourKobo),
    outOfRegionSurchargeKobo: String(rule.outOfRegionSurchargeKobo),
    kmPerLitre: String(rule.kmPerLitre),
    fuelType: rule.fuelType,
  };
}

/** Rows shown before "Show more": the full table has over 200 routes. */
const PAGE_ROWS = 25;

export default function PricingManagementPage() {
  const queryClient = useQueryClient();
  const role = useAuthStore((state) => state.user?.role);
  const canManage = role === 'admin' || role === 'sub_admin';
  const rules = useQuery({ queryKey: ['admin-pricing-rules'], queryFn: listPricingRules });
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });
  const [origin, setOrigin] = useState('');
  const distances = useQuery({
    queryKey: ['admin-state-distances', origin],
    queryFn: () => listStateDistances(origin || undefined),
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rateDraft, setRateDraft] = useState<RateDraft>({});
  const [distanceForm, setDistanceForm] = useState({ originState: '', destinationState: '', distanceKm: '' });
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE_ROWS);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-pricing-rules'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-state-distances'] });
  };
  const saveRule = useMutation({
    mutationFn: ({ id, input }: { id: string; input: PricingRuleInput }) => savePricingRule(id, input),
    onSuccess: () => { toast.success('Pricing rule saved'); setEditingId(null); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const saveDistance = useMutation({
    mutationFn: saveStateDistance,
    onSuccess: () => {
      toast.success('Route distance saved');
      setDistanceForm({ originState: '', destinationState: '', distanceKm: '' });
      void queryClient.invalidateQueries({ queryKey: ['admin-state-distances'] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const stateName = (slug: string) => states.data?.find((item) => item.slug === slug)?.name ?? slug;
  const visibleDistances = distances.data?.filter((item) => (
    `${stateName(item.originState)} ${stateName(item.destinationState)}`.toLowerCase().includes(search.toLowerCase())
  )) ?? [];

  function submitRate(rule: PricingRule) {
    const numeric = RATE_FIELDS.map(({ key }) => key).filter((key) => key !== 'fuelType');
    const payload = Object.fromEntries(numeric.map((key) => [key, Number(rateDraft[key])])) as unknown as Omit<PricingRuleInput, 'fuelType'>;
    if (numeric.some((key) => !Number.isFinite(payload[key]) || payload[key] < 0)) {
      toast.error('Enter valid non-negative rates and fuel efficiency');
      return;
    }
    if (payload.kmPerLitre <= 0) {
      toast.error('Fuel efficiency must be greater than zero');
      return;
    }
    saveRule.mutate({ id: rule.vehicleTypeId, input: { ...payload, fuelType: rateDraft.fuelType as 'petrol' | 'diesel' } });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Pricing controls</p>
        <h1 className="mt-2 text-3xl font-black text-white">Pricing & distances</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
          Maintain vehicle rate cards and estimated state-to-state road distances. Customer estimates and locked booking quotes use these values.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Vehicle rate cards</h2>
            <p className="mt-1 text-xs text-gray-500">What each vehicle costs the customer. Fuel figures are internal and only used to work out your margin.</p>
          </div>
          <button type="button" onClick={() => void rules.refetch()} className="inline-flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-gold"><RefreshCw size={13} /> Refresh</button>
        </div>
        {rules.isPending ? (
          <div className="mt-4 h-40 animate-pulse rounded-xl bg-surface-raised" />
        ) : rules.isError ? (
          <div className="mt-4 rounded-xl border border-red-400/20 p-5 text-sm text-red-200">Unable to load rate cards: {extractApiError(rules.error)}</div>
        ) : (
          <div className="mt-4 space-y-3">
            {rules.data.map((rule) => (
              <article key={rule.vehicleTypeId} className="rounded-xl border border-border bg-surface-raised/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">{rule.vehicleTypeName}</h3>
                    <p className="mt-1 text-xs text-gray-500">{rule.configured ? `Version ${rule.version ?? 1}${rule.updatedAt ? ` · updated ${new Date(rule.updatedAt).toLocaleDateString('en-NG')}` : ''}` : 'No pricing rule is configured yet'}</p>
                  </div>
                  {canManage && editingId !== rule.vehicleTypeId && (
                    <button type="button" onClick={() => { setEditingId(rule.vehicleTypeId); setRateDraft(draftFromRule(rule)); }} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white">{rule.configured ? 'Edit rate card' : 'Configure rate card'}</button>
                  )}
                  {!canManage && rule.configured && (
                    <p className="text-xs text-gray-400">Within region: {(rule.baseRatePerDayWithinRegionKobo / 100).toLocaleString('en-NG')} NGN/day</p>
                  )}
                </div>
                {editingId !== rule.vehicleTypeId && rule.configured && (
                  <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                      <dt className="text-[11px] text-gray-500">Daily · within region</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{formatCurrency(rule.baseRatePerDayWithinRegionKobo / 100)}<span className="ml-1 text-[10px] font-normal text-gray-500">/day</span></dd>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                      <dt className="text-[11px] text-gray-500">Daily · outstation</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{formatCurrency(rule.baseRatePerDayOutstationKobo / 100)}<span className="ml-1 text-[10px] font-normal text-gray-500">/day</span></dd>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                      <dt className="text-[11px] text-gray-500">Distance rate</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{formatCurrency(rule.perKmRateKobo / 100)}<span className="ml-1 text-[10px] font-normal text-gray-500">/km</span></dd>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                      <dt className="text-[11px] text-gray-500">Overtime</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{formatCurrency(rule.overtimePerHourKobo / 100)}<span className="ml-1 text-[10px] font-normal text-gray-500">/hour</span></dd>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                      <dt className="text-[11px] text-gray-500">Out-of-region surcharge</dt>
                      <dd className="mt-1 text-sm font-semibold text-white">{formatCurrency(rule.outOfRegionSurchargeKobo / 100)}</dd>
                    </div>
                    {canManage && (
                      <>
                        <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                          <dt className="text-[11px] text-gray-500">Fuel efficiency</dt>
                          <dd className="mt-1 text-sm font-semibold text-white">{rule.kmPerLitre} km/L</dd>
                        </div>
                        <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
                          <dt className="text-[11px] text-gray-500">Fuel type</dt>
                          <dd className="mt-1 text-sm font-semibold capitalize text-white">{rule.fuelType}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                )}
                {editingId === rule.vehicleTypeId && (
                  <form onSubmit={(event) => { event.preventDefault(); submitRate(rule); }} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {RATE_FIELDS.map(({ key, label, step }) => (
                      <label key={key} className="text-xs font-medium text-gray-400">
                        {label}
                        <input required type="number" min={key === 'kmPerLitre' ? '0.1' : '0'} step={step ?? '1'} value={rateDraft[key] ?? ''} onChange={(event) => setRateDraft((current) => ({ ...current, [key]: event.target.value }))} className="mt-1.5 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white" />
                      </label>
                    ))}
                    <label className="text-xs font-medium text-gray-400">
                      Fuel type
                      <select required value={rateDraft.fuelType ?? ''} onChange={(event) => setRateDraft((current) => ({ ...current, fuelType: event.target.value }))} className="mt-1.5 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white">
                        <option value="" disabled>Select fuel</option><option value="petrol">Petrol</option><option value="diesel">Diesel</option>
                      </select>
                    </label>
                    <div className="flex items-end gap-2">
                      <button type="submit" disabled={saveRule.isPending} className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-xs font-bold text-black disabled:opacity-50"><Save size={13} /> Save</button>
                      <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-border px-4 py-2 text-xs text-gray-300">Cancel</button>
                    </div>
                  </form>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">State-to-state distances</h2>
            <p className="mt-1 text-xs text-gray-500">Approximate road distance in kilometres; add or update a directed route.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <span>Filter origin</span>
            <div className="w-48">
              <StateSelect
                value={origin}
                options={states.data ?? []}
                onChange={setOrigin}
                placeholder="All origins"
                ariaLabel="Filter origin"
                clearLabel="All origins"
                disabled={states.isPending}
              />
            </div>
          </div>
        </div>

        {canManage && (
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!distanceForm.originState || !distanceForm.destinationState) {
              toast.error('Choose both states for the route');
              return;
            }
            saveDistance.mutate({ originState: distanceForm.originState, destinationState: distanceForm.destinationState, distanceKm: Number(distanceForm.distanceKm) });
          }} className="mt-4 grid gap-3 rounded-xl border border-gold/20 bg-gold/[0.03] p-4 sm:grid-cols-2 lg:grid-cols-4">
            <StateSelect
              value={distanceForm.originState}
              options={states.data?.filter((state) => state.canBeOrigin) ?? []}
              onChange={(originState) => setDistanceForm((current) => ({ ...current, originState }))}
              placeholder="From state"
              ariaLabel="Origin state"
              disabled={states.isPending}
            />
            <StateSelect
              value={distanceForm.destinationState}
              options={states.data ?? []}
              onChange={(destinationState) => setDistanceForm((current) => ({ ...current, destinationState }))}
              placeholder="To state"
              ariaLabel="Destination state"
              disabled={states.isPending}
            />
            <input required type="number" min={1} max={5000} value={distanceForm.distanceKm} onChange={(event) => setDistanceForm((current) => ({ ...current, distanceKm: event.target.value }))} placeholder="Distance (km)" className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white" />
            <button type="submit" disabled={saveDistance.isPending} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-bold text-black disabled:opacity-50"><Save size={14} /> Save distance</button>
          </form>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="sr-only" htmlFor="distance-search">Search routes</label>
          <input id="distance-search" value={search} onChange={(event) => { setSearch(event.target.value); setShown(PAGE_ROWS); }} placeholder="Search states" className="w-full max-w-sm rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white placeholder:text-gray-600" />
          <span className="text-xs text-gray-500">{visibleDistances.length === (distances.data?.length ?? 0) ? `${visibleDistances.length} routes` : `${visibleDistances.length} of ${distances.data?.length ?? 0} routes`}</span>
        </div>
        {distances.isPending ? (
          <div className="mt-4 h-32 animate-pulse rounded-xl bg-surface-raised" />
        ) : distances.isError ? (
          <p className="mt-4 rounded-xl border border-red-400/20 p-4 text-sm text-red-200">Unable to load distances: {extractApiError(distances.error)}</p>
        ) : (
          <TableCard
            className="mt-3"
            footer={
              visibleDistances.length > shown && (
                <button type="button" onClick={() => setShown((n) => n + 50)} className="block w-full border-t border-border bg-surface-raised/50 px-4 py-3 text-sm font-semibold text-gold hover:bg-surface-raised">
                  Show more ({visibleDistances.length - shown} left)
                </button>
              )
            }
          >
            <Table>
              <THead>
                <Th>Origin</Th>
                <Th>Destination</Th>
                <Th align="right">Distance</Th>
                <Th className="hidden sm:table-cell">Source</Th>
              </THead>
              <TBody>
                {visibleDistances.slice(0, shown).map((distance) => (
                  <Tr key={`${distance.originState}-${distance.destinationState}`}>
                    <Td className="text-gray-300">{stateName(distance.originState)}</Td>
                    <Td className="text-gray-300">{stateName(distance.destinationState)}</Td>
                    <Td align="right" className="whitespace-nowrap font-semibold tabular-nums text-white">{distance.distanceKm.toLocaleString()} km</Td>
                    <Td className="hidden sm:table-cell">
                      <span className={distance.approximate ? 'text-xs text-gray-500' : 'text-xs font-semibold text-emerald-300'}>
                        {distance.approximate ? 'Seed estimate' : 'Admin verified'}
                      </span>
                    </Td>
                  </Tr>
                ))}
                {!visibleDistances.length && <TableMessage colSpan={4}>No matching routes.</TableMessage>}
              </TBody>
            </Table>
          </TableCard>
        )}
      </section>
    </div>
  );
}
