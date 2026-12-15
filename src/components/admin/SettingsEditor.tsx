'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import type { StateOption } from '@/lib/api/pricing';
import type { SettingKey } from '@/lib/api/operations';
import { Table, TableCard, TBody, Th, THead } from '@/components/ui/DataTable';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { decimalInput, digitsOnly, signedNumberInput, wholeNumberInput } from '@/lib/number-input';

type SettingsValue = Record<string, unknown>;

interface SettingsEditorProps {
  settingKey: SettingKey;
  value: SettingsValue;
  states: StateOption[];
  statesLoading: boolean;
  statesError?: string;
  onRetryStates: () => void;
  onChange: (value: SettingsValue) => void;
}

const controlClass =
  'h-11 w-full rounded-lg border border-border bg-surface-dark px-3 text-sm text-white outline-none transition-colors focus:border-gold focus:ring-2 focus:ring-gold/20';
const providerOptions = [
  { value: 'paystack', label: 'Paystack' },
  { value: 'monnify', label: 'Monnify' },
];
const channelOptions = [
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'ussd', label: 'USSD' },
];
const monthOptions = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
].map((label, index) => ({ value: String(index + 1), label }));
const hijriMonthOptions = [
  'Muharram', 'Safar', "Rabi' al-awwal", "Rabi' al-thani",
  'Jumada al-awwal', 'Jumada al-thani', 'Rajab', "Sha'ban",
  'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah',
].map((label, index) => ({ value: String(index + 1), label }));
const roles = [
  { value: 'admin', label: 'Admin' },
  { value: 'sub_admin', label: 'Sub-admin' },
  { value: 'staff', label: 'Staff' },
];
const permissionGroups = [
  {
    label: 'Vehicle fleet',
    permissions: [
      { key: 'vehicle_types:read', label: 'View vehicle types', description: 'See the available vehicles.' },
      { key: 'vehicle_types:manage', label: 'Manage vehicle types', description: 'Add or edit vehicle types.' },
      { key: 'vehicle_types:availability', label: 'Update vehicle availability', description: 'Mark vehicles available or unavailable.' },
    ],
  },
  {
    label: 'Pricing',
    permissions: [
      { key: 'pricing:read', label: 'View prices', description: 'See current rates and route prices.' },
      { key: 'pricing:manage', label: 'Change prices', description: 'Edit vehicle rates and distances.' },
    ],
  },
  {
    label: 'Platform settings',
    permissions: [
      { key: 'settings:read', label: 'View platform settings', description: 'Open the settings page.' },
      { key: 'settings:manage', label: 'Change platform settings', description: 'Save changes to platform settings.' },
    ],
  },
  {
    label: 'Bookings',
    permissions: [
      { key: 'bookings:read', label: 'View bookings', description: 'See booking requests and details.' },
      { key: 'bookings:create', label: 'Create bookings', description: 'Create a booking on behalf of a customer.' },
      { key: 'bookings:manage_status', label: 'Update booking status', description: 'Confirm, reject, or otherwise update bookings.' },
      { key: 'bookings:adjust_price', label: 'Adjust booking prices', description: 'Change a booking price.' },
    ],
  },
  {
    label: 'Payments and refunds',
    permissions: [
      { key: 'payments:record_offline', label: 'Record offline payments', description: 'Record payments received outside the platform.' },
      { key: 'refunds:override', label: 'Override refund decisions', description: 'Override the standard refund calculation.' },
    ],
  },
  {
    label: 'Reports and vehicle images',
    permissions: [
      { key: 'metrics:read', label: 'View reports', description: 'See operational totals and metrics.' },
      { key: 'images:manage', label: 'Manage vehicle images', description: 'Add, remove, or change vehicle photos.' },
    ],
  },
];

function isRecord(value: unknown): value is SettingsValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): SettingsValue {
  return isRecord(value) ? value : {};
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asRecordArray(value: unknown): SettingsValue[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface-dark/60 p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="font-semibold text-white">{title}</h3>
        {description && <p className="mt-1 text-sm leading-5 text-gray-400">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  help,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  help?: string;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const decimals = (String(step).split('.')[1] ?? '').length;
  const signed = (min ?? 0) < 0;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">{label}</label>
      <div className="relative">
        <input
          id={id}
          {...(signed ? signedNumberInput : decimals ? decimalInput : wholeNumberInput)}
          maxLength={12}
          value={text}
          onChange={(event) => setText(digitsOnly(event.target.value, decimals, signed))}
          onBlur={() => {
            const parsed = Number(text);
            if (!text.trim() || !Number.isFinite(parsed)) return setText(String(value));
            const clamped = Math.min(max ?? Infinity, Math.max(min ?? 0, parsed));
            setText(String(clamped));
            onChange(clamped);
          }}
          className={`${controlClass} ${unit ? 'pr-16' : ''}`}
        />
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">{unit}</span>}
      </div>
      {help && <p className="mt-1.5 text-xs leading-4 text-gray-500">{help}</p>}
    </div>
  );
}

function MoneyField({
  label,
  valueKobo,
  onChange,
  help,
}: {
  label: string;
  valueKobo: number;
  onChange: (valueKobo: number) => void;
  help?: string;
}) {
  const id = useId();
  const [text, setText] = useState(String(valueKobo / 100));
  useEffect(() => setText(String(valueKobo / 100)), [valueKobo]);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">₦</span>
        <input
          id={id}
          {...decimalInput}
          maxLength={12}
          value={text}
          onChange={(event) => setText(digitsOnly(event.target.value, 2))}
          onBlur={() => {
            const parsed = Number(text);
            if (text.trim() && Number.isFinite(parsed) && parsed >= 0) onChange(Math.round(parsed * 100));
            else setText(String(valueKobo / 100));
          }}
          className={`${controlClass} pl-8`}
        />
      </div>
      {help && <p className="mt-1.5 text-xs leading-4 text-gray-500">{help}</p>}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  maxLength,
  help,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  help?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={controlClass}
      />
      {help && <p className="mt-1.5 text-xs leading-4 text-gray-500">{help}</p>}
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 block text-sm font-medium text-gray-200">{label}</p>
      <Select ariaLabel={label} value={value} onChange={onChange} options={options} className="rounded-lg bg-surface-dark" />
    </div>
  );
}

function StateMultiSelect({
  label,
  description,
  value,
  states,
  loading,
  error,
  onRetry,
  onChange,
}: {
  label: string;
  description: string;
  value: string[];
  states: StateOption[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  onChange: (value: string[]) => void;
}) {
  const id = useId();
  const [search, setSearch] = useState('');
  const selected = new Set(value);
  const filtered = states.filter((state) => state.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-white">{label}</h4>
          <p className="mt-1 text-xs text-gray-400">{description}</p>
        </div>
        <span className="rounded-full bg-gold/10 px-2.5 py-1 text-xs font-medium text-gold">{value.length} selected</span>
      </div>
      {value.length > 0 && (
        <ul aria-label="Selected states" className="mt-3 flex flex-wrap gap-1.5">
          {states.filter((state) => selected.has(state.slug)).map((state) => (
            <li key={state.slug} className="inline-flex items-center gap-1 rounded-full border border-gold/30 bg-gold/10 py-0.5 pl-2.5 pr-1 text-xs font-medium text-gold">
              {state.name}
              <button type="button" onClick={() => onChange(value.filter((slug) => slug !== state.slug))} aria-label={`Remove ${state.name}`} className="rounded-full px-1 text-gold/70 hover:text-white">×</button>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor={id} className="sr-only">Search states</label>
      <input
        id={id}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search states"
        className={`${controlClass} mt-3`}
      />
      {error ? (
        <div role="alert" className="mt-3 rounded-lg border border-red-400/20 p-3 text-sm text-red-200">
          States could not be loaded. {error}
          <button type="button" onClick={onRetry} className="ml-2 text-gold underline">Try again</button>
        </div>
      ) : loading ? (
        <div aria-hidden="true" className="mt-3 grid grid-cols-1 gap-1 rounded-lg border border-border p-2 sm:grid-cols-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5 px-2 py-2">
              <div className="h-4 w-4 animate-pulse rounded bg-surface-raised" />
              <div className={`h-3 animate-pulse rounded bg-surface-raised ${i % 3 ? 'w-20' : 'w-28'}`} />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 grid max-h-52 grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2">
          {filtered.map((state) => {
            const checked = selected.has(state.slug);
            return (
              <label key={state.slug} className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-gray-300 hover:bg-surface-raised">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    if (checked && value.length === 1) return;
                    onChange(checked ? value.filter((slug) => slug !== state.slug) : [...value, state.slug]);
                  }}
                  className="h-4 w-4 accent-gold"
                />
                {state.name}
              </label>
            );
          })}
          {!filtered.length && <p className="col-span-full px-2 py-4 text-center text-xs text-gray-500">No states match that search.</p>}
        </div>
      )}
      {!loading && !error && value.length === 1 && <p className="mt-2 text-xs text-gray-500">At least one state must remain selected.</p>}
    </div>
  );
}

function BookingEditor({
  value,
  update,
  states,
  statesLoading,
  statesError,
  onRetryStates,
}: {
  value: SettingsValue;
  update: (key: string, value: unknown) => void;
  states: StateOption[];
  statesLoading: boolean;
  statesError?: string;
  onRetryStates: () => void;
}) {
  return (
    <div className="space-y-4">
      <Section title="Where bookings can start" description="Choose the states customers may select as their pickup location.">
        <StateMultiSelect
          label="Available pickup states"
          description="At least one state must be selected."
          value={asStringArray(value.originStates)}
          states={states}
          loading={statesLoading}
          error={statesError}
          onRetry={onRetryStates}
          onChange={(next) => update('originStates', next)}
        />
      </Section>
      <Section title="Booking timing and limits" description="Set how early customers can book and how long unfinished bookings remain active.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <NumberField label="Maximum passengers per booking" value={asNumber(value.maxPassengersPerBooking)} min={1} max={10000} onChange={(next) => update('maxPassengersPerBooking', next)} help="Largest group a customer can book alone. Bigger groups are sent to chat; staff bookings have no limit." />
          <NumberField label="Minimum notice before pickup" value={asNumber(value.minLeadTimeHours)} min={0} max={720} unit="hours" step={0.5} onChange={(next) => update('minLeadTimeHours', next)} help="Customers cannot request a pickup sooner than this." />
          <NumberField label="How far ahead customers can book" value={asNumber(value.maxAdvanceDays)} min={1} max={730} unit="days" onChange={(next) => update('maxAdvanceDays', next)} />
          <NumberField label="Keep customer drafts" value={Math.round((asNumber(value.draftExpiryMinutes) / 1440) * 100) / 100} min={0.5} max={30} step={0.5} unit="days" onChange={(next) => update('draftExpiryMinutes', Math.max(5, Math.round(next * 1440)))} help="Unpaid drafts a customer started are removed after this long without changes. Drafts hold no vehicles. Never kept past the pickup cut-off." />
          <NumberField label="Keep drafts our team made" value={Math.round((asNumber(value.staffDraftExpiryMinutes) / 1440) * 100) / 100} min={0.5} max={30} step={0.5} unit="days" onChange={(next) => update('staffDraftExpiryMinutes', Math.max(5, Math.round(next * 1440)))} help="Same, for bookings staff created for a customer, so they have time to review and pay." />
          <NumberField label="Checkout hold" value={asNumber(value.pendingPaymentExpiryMinutes)} min={5} max={10080} unit="minutes" onChange={(next) => update('pendingPaymentExpiryMinutes', next)} help="Vehicles are reserved this long once a customer starts paying. Keep it short so unpaid checkouts don't block buses." />
          <NumberField label="Payment session duration" value={asNumber(value.paymentAttemptTtlMinutes)} min={5} max={1440} unit="minutes" onChange={(next) => update('paymentAttemptTtlMinutes', next)} help="How long a payment page or link remains active." />
        </div>
      </Section>
    </div>
  );
}

function PricingEditor({
  value,
  update,
  states,
  statesLoading,
  statesError,
  onRetryStates,
}: {
  value: SettingsValue;
  update: (key: string, value: unknown) => void;
  states: StateOption[];
  statesLoading: boolean;
  statesError?: string;
  onRetryStates: () => void;
}) {
  const fuelPrices = asRecord(value.fuelPricePerLitreKobo);
  const holidayRules = asRecord(value.publicHolidays);
  const peakPeriods = asRecordArray(value.peakPeriods);
  const updateFuelPrice = (fuel: 'petrol' | 'diesel', next: number) => {
    update('fuelPricePerLitreKobo', { ...fuelPrices, [fuel]: next });
  };
  const updateHolidayRules = (key: string, next: unknown) => {
    update('publicHolidays', { ...holidayRules, [key]: next });
  };
  const updatePeakPeriod = (index: number, key: string, next: unknown) => {
    update('peakPeriods', peakPeriods.map((period, periodIndex) => periodIndex === index ? { ...period, [key]: next } : period));
  };
  return (
    <div className="space-y-4">
      <Section title="Service area" description="Trips within these states use your within-region vehicle rates.">
        <StateMultiSelect
          label="Home region"
          description="These states are treated as your regular operating region."
          value={asStringArray(value.homeRegionStates)}
          states={states}
          loading={statesLoading}
          error={statesError}
          onRetry={onRetryStates}
          onChange={(next) => update('homeRegionStates', next)}
        />
      </Section>
      <Section title="Customer charges" description="These charges are added to the vehicle rate when a quote is calculated.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <NumberField label="Service fee" value={asNumber(value.serviceFeePercent)} min={0} max={100} step={0.1} unit="%" onChange={(next) => update('serviceFeePercent', next)} />
          <MoneyField label="Fixed service fee" valueKobo={asNumber(value.serviceFeeFlatKobo)} onChange={(next) => update('serviceFeeFlatKobo', next)} help="Added once to each booking." />
          <NumberField label="Tax" value={asNumber(value.taxPercent)} min={0} max={100} step={0.1} unit="%" onChange={(next) => update('taxPercent', next)} />
          <NumberField label="Minimum profit margin" value={asNumber(value.minMarginPercent)} min={0} max={100} step={0.1} unit="%" onChange={(next) => update('minMarginPercent', next)} help="Warn when a quote falls below this margin." />
          <NumberField label="Quote price hold" value={asNumber(value.quoteLockMinutes)} min={1} max={1440} unit="minutes" onChange={(next) => update('quoteLockMinutes', next)} help="How long a shown price stays valid." />
          <NumberField label="Busy-season price multiplier" value={asNumber(value.peakMultiplier, 1)} min={1} max={5} step={0.05} onChange={(next) => update('peakMultiplier', next)} help="For example, 1.15 means a 15% increase." />
        </div>
      </Section>
      <Section title="Driver and fuel costs" description="Used internally to estimate costs and check whether a quote is profitable.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <MoneyField label="Driver cost per day" valueKobo={asNumber(value.driverCostPerDayKobo)} onChange={(next) => update('driverCostPerDayKobo', next)} />
          <MoneyField label="Driver overnight allowance" valueKobo={asNumber(value.driverOvernightAllowanceKobo)} onChange={(next) => update('driverOvernightAllowanceKobo', next)} />
          <MoneyField label="Petrol price per litre" valueKobo={asNumber(fuelPrices.petrol)} onChange={(next) => updateFuelPrice('petrol', next)} />
          <MoneyField label="Diesel price per litre" valueKobo={asNumber(fuelPrices.diesel)} onChange={(next) => updateFuelPrice('diesel', next)} />
          <NumberField label="Average driving speed" value={asNumber(value.averageSpeedKmh)} min={10} max={150} unit="km/h" onChange={(next) => update('averageSpeedKmh', next)} help="Used to estimate journey time." />
          <NumberField label="Hours included in a day's rate" value={asNumber(value.includedHoursPerDay)} min={1} max={24} unit="hours" step={0.5} onChange={(next) => update('includedHoursPerDay', next)} />
          <NumberField label="Charge for idle days between trips" value={asNumber(value.idleDayRatePercent)} min={0} max={100} step={0.1} unit="%" onChange={(next) => update('idleDayRatePercent', next)} help="Share of the daily rate charged when a vehicle waits between trip legs." />
          <div className="sm:col-span-2 xl:col-span-3">
            <TextField label="Fuel price note" value={asString(value.fuelPriceNote)} maxLength={500} onChange={(next) => update('fuelPriceNote', next)} help="A reminder about where or when these fuel prices were checked." />
          </div>
        </div>
      </Section>
      <Section title="Busy-season dates" description="Add dates when the busy-season price multiplier should apply each year.">
        <div className="space-y-3">
          {peakPeriods.map((period, index) => (
            <div key={`peak-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1.5fr)_auto]">
              <SelectField label="Month" value={String(asNumber(period.month, 1))} options={monthOptions} onChange={(next) => updatePeakPeriod(index, 'month', Number(next))} />
              <NumberField label="Starts on day" value={asNumber(period.fromDay, 1)} min={1} max={asNumber(period.toDay, 31)} onChange={(next) => updatePeakPeriod(index, 'fromDay', next)} />
              <NumberField label="Ends on day" value={asNumber(period.toDay, 1)} min={asNumber(period.fromDay, 1)} max={31} onChange={(next) => updatePeakPeriod(index, 'toDay', next)} />
              <TextField label="Name" value={asString(period.label)} maxLength={100} onChange={(next) => updatePeakPeriod(index, 'label', next)} />
              <button type="button" onClick={() => update('peakPeriods', peakPeriods.filter((_, periodIndex) => periodIndex !== index))} aria-label={`Remove busy-season period ${index + 1}`} className="mt-auto inline-flex h-11 items-center justify-center rounded-lg border border-border px-3 text-gray-400 transition-colors hover:border-red-400/40 hover:text-red-200">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {!peakPeriods.length && <p className="rounded-lg bg-surface p-3 text-sm text-gray-400">No busy-season dates are set.</p>}
          <button type="button" disabled={peakPeriods.length >= 50} onClick={() => update('peakPeriods', [...peakPeriods, { month: 12, fromDay: 20, toDay: 31, label: 'Busy season' }])} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-gray-200 transition-colors hover:border-gold/40 hover:text-gold disabled:opacity-50">
            <Plus size={15} /> Add dates
          </button>
        </div>
      </Section>
      <HolidayRulesEditor value={holidayRules} update={updateHolidayRules} />
    </div>
  );
}

function HolidayRulesEditor({
  value,
  update,
}: {
  value: SettingsValue;
  update: (key: string, value: unknown) => void;
}) {
  const fixed = asRecordArray(value.fixed);
  const easter = asRecordArray(value.easter);
  const islamic = asRecordArray(value.islamic);
  return (
    <Section title="Public holidays" description="Recurring holidays are applied automatically. Add a one-off date when a holiday is announced or exclude a date if it should not affect prices.">
      <div className="space-y-5">
        <div>
          <h4 className="mb-3 text-sm font-medium text-white">Same date every year</h4>
          <div className="space-y-3">
            {fixed.map((rule, index) => (
              <div key={`fixed-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.5fr)_auto]">
                <SelectField label="Month" value={String(asNumber(rule.month, 1))} options={monthOptions} onChange={(next) => update('fixed', fixed.map((item, itemIndex) => itemIndex === index ? { ...item, month: Number(next) } : item))} />
                <NumberField label="Day" value={asNumber(rule.day, 1)} min={1} max={31} onChange={(next) => update('fixed', fixed.map((item, itemIndex) => itemIndex === index ? { ...item, day: next } : item))} />
                <TextField label="Holiday name" value={asString(rule.label)} maxLength={100} onChange={(next) => update('fixed', fixed.map((item, itemIndex) => itemIndex === index ? { ...item, label: next } : item))} />
                <button type="button" onClick={() => update('fixed', fixed.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${asString(rule.label, 'holiday')}`} className="mt-auto inline-flex h-11 items-center justify-center rounded-lg border border-border px-3 text-gray-400 transition-colors hover:border-red-400/40 hover:text-red-200"><Trash2 size={16} /></button>
              </div>
            ))}
            <button type="button" disabled={fixed.length >= 50} onClick={() => update('fixed', [...fixed, { month: 1, day: 1, label: 'New holiday' }])} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-gray-200 hover:border-gold/40 hover:text-gold disabled:opacity-50"><Plus size={15} /> Add recurring date</button>
          </div>
        </div>

        <div className="border-t border-border pt-5">
          <h4 className="mb-3 text-sm font-medium text-white">Easter-related holidays</h4>
          <div className="space-y-3">
            {easter.map((rule, index) => (
              <div key={`easter-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]">
                <NumberField label="Days from Easter Sunday" value={asNumber(rule.offsetDays)} min={-60} max={60} onChange={(next) => update('easter', easter.map((item, itemIndex) => itemIndex === index ? { ...item, offsetDays: next } : item))} help="Use a negative number for days before Easter." />
                <TextField label="Holiday name" value={asString(rule.label)} maxLength={100} onChange={(next) => update('easter', easter.map((item, itemIndex) => itemIndex === index ? { ...item, label: next } : item))} />
                <button type="button" onClick={() => update('easter', easter.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${asString(rule.label, 'Easter holiday')}`} className="mt-auto inline-flex h-11 items-center justify-center rounded-lg border border-border px-3 text-gray-400 transition-colors hover:border-red-400/40 hover:text-red-200"><Trash2 size={16} /></button>
              </div>
            ))}
            <button type="button" disabled={easter.length >= 20} onClick={() => update('easter', [...easter, { offsetDays: 0, label: 'Easter holiday' }])} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-gray-200 hover:border-gold/40 hover:text-gold disabled:opacity-50"><Plus size={15} /> Add Easter-related date</button>
          </div>
        </div>

        <div className="border-t border-border pt-5">
          <h4 className="mb-1 text-sm font-medium text-white">Islamic holidays</h4>
          <p className="mb-3 text-xs text-gray-500">The platform calculates these dates using the Hijri calendar. Extra days allow for public holidays that span more than one day.</p>
          <div className="space-y-3">
            {islamic.map((rule, index) => (
              <div key={`islamic-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1.3fr)_auto]">
                <SelectField label="Hijri month" value={String(asNumber(rule.hijriMonth, 1))} options={hijriMonthOptions} onChange={(next) => update('islamic', islamic.map((item, itemIndex) => itemIndex === index ? { ...item, hijriMonth: Number(next) } : item))} />
                <NumberField label="Day of month" value={asNumber(rule.hijriDay, 1)} min={1} max={30} onChange={(next) => update('islamic', islamic.map((item, itemIndex) => itemIndex === index ? { ...item, hijriDay: next } : item))} />
                <NumberField label="Extra days" value={asNumber(rule.extraDays)} min={0} max={5} onChange={(next) => update('islamic', islamic.map((item, itemIndex) => itemIndex === index ? { ...item, extraDays: next } : item))} />
                <TextField label="Holiday name" value={asString(rule.label)} maxLength={100} onChange={(next) => update('islamic', islamic.map((item, itemIndex) => itemIndex === index ? { ...item, label: next } : item))} />
                <button type="button" onClick={() => update('islamic', islamic.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${asString(rule.label, 'Islamic holiday')}`} className="mt-auto inline-flex h-11 items-center justify-center rounded-lg border border-border px-3 text-gray-400 transition-colors hover:border-red-400/40 hover:text-red-200"><Trash2 size={16} /></button>
              </div>
            ))}
            <button type="button" disabled={islamic.length >= 20} onClick={() => update('islamic', [...islamic, { hijriMonth: 1, hijriDay: 1, extraDays: 0, label: 'Islamic holiday' }])} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-gray-200 hover:border-gold/40 hover:text-gold disabled:opacity-50"><Plus size={15} /> Add Islamic holiday</button>
          </div>
        </div>

        <div className="grid gap-5 border-t border-border pt-5 lg:grid-cols-2">
          <DateListEditor
            title="Additional holiday dates"
            description="Add a one-time public holiday date."
            values={asStringArray(value.additionalDates)}
            onChange={(next) => update('additionalDates', next)}
          />
          <DateListEditor
            title="Dates to exclude"
            description="These dates will not be treated as public holidays."
            values={asStringArray(value.excludedDates)}
            onChange={(next) => update('excludedDates', next)}
          />
        </div>
      </div>
    </Section>
  );
}

function DateListEditor({
  title,
  description,
  values,
  onChange,
}: {
  title: string;
  description: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [date, setDate] = useState('');
  const max = 200;
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <h4 className="text-sm font-semibold text-white">{title}</h4>
      <p className="mt-1 text-xs text-gray-400">{description}</p>
      <div className="mt-3 flex gap-2">
        <DatePicker value={date} onChange={setDate} ariaLabel={title} className="h-11 flex-1 rounded-lg bg-surface-dark" />
        <button type="button" disabled={!date || values.includes(date) || values.length >= max} onClick={() => { onChange([...values, date].sort()); setDate(''); }} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-gold px-3 text-sm font-semibold text-black disabled:opacity-50"><Plus size={15} /> Add</button>
      </div>
      <div className="mt-3 flex max-h-32 flex-wrap gap-2 overflow-y-auto">
        {values.map((item) => (
          <span key={item} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-dark px-2.5 py-1 text-xs text-gray-200">
            {item}
            <button type="button" onClick={() => onChange(values.filter((dateValue) => dateValue !== item))} aria-label={`Remove ${item}`} className="ml-1 text-gray-500 hover:text-red-200"><Trash2 size={12} /></button>
          </span>
        ))}
        {!values.length && <span className="text-xs text-gray-500">No dates added.</span>}
      </div>
    </div>
  );
}

function PaymentsEditor({ value, update }: { value: SettingsValue; update: (key: string, value: unknown) => void }) {
  const routing = asRecord(value.routing);
  const updateProviders = (channel: string, next: string[]) => update('routing', { ...routing, [channel]: next });
  return (
    <div className="space-y-4">
      <Section title="How customers pay" description="Set the amount due at booking and the payment methods customers can use.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <NumberField label="Deposit required at booking" value={asNumber(value.depositPercent)} min={1} max={99} unit="%" onChange={(next) => update('depositPercent', next)} />
          <NumberField label="Balance due before pickup" value={asNumber(value.balanceDueHoursBeforePickup)} min={0} max={720} step={0.5} unit="hours" onChange={(next) => update('balanceDueHoursBeforePickup', next)} help="Set to 0 if the remaining balance is due at pickup." />
          <SelectField label="Preferred payment method" value={asString(value.defaultChannel, 'card')} options={channelOptions} onChange={(next) => update('defaultChannel', next)} />
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-4">
          <input type="checkbox" checked={value.halfPaymentAllowed === true} onChange={(event) => update('halfPaymentAllowed', event.target.checked)} className="mt-0.5 h-4 w-4 accent-gold" />
          <span>
            <span className="block text-sm font-medium text-white">Allow customers to pay in two instalments</span>
            <span className="mt-1 block text-xs text-gray-400">When enabled, customers can pay the deposit first and the balance later.</span>
          </span>
        </label>
      </Section>
      <Section title="Payment provider order" description="For each payment method, providers are tried from top to bottom. Use the arrows to change the order.">
        <div className="grid gap-4 lg:grid-cols-3">
          {channelOptions.map((channel) => {
            const providers = asStringArray(routing[channel.value]);
            return (
              <div key={channel.value} className="rounded-xl border border-border bg-surface p-4">
                <h4 className="text-sm font-semibold text-white">{channel.label}</h4>
                <ol className="mt-3 space-y-2">
                  {providers.map((provider, index) => {
                    const providerLabel = providerOptions.find((option) => option.value === provider)?.label ?? provider;
                    return (
                      <li key={`${provider}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-dark px-3 py-2">
                        <span className="text-sm text-gray-200"><span className="mr-2 text-xs text-gray-500">{index + 1}.</span>{providerLabel}</span>
                        <div className="flex gap-1">
                          <button type="button" disabled={index === 0} onClick={() => { const next = [...providers]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; updateProviders(channel.value, next); }} aria-label={`Move ${providerLabel} up`} className="rounded p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white disabled:opacity-30"><ChevronUp size={15} /></button>
                          <button type="button" disabled={index === providers.length - 1} onClick={() => { const next = [...providers]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; updateProviders(channel.value, next); }} aria-label={`Move ${providerLabel} down`} className="rounded p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white disabled:opacity-30"><ChevronDown size={15} /></button>
                          <button type="button" disabled={providers.length <= 1} onClick={() => updateProviders(channel.value, providers.filter((_, providerIndex) => providerIndex !== index))} aria-label={`Remove ${providerLabel} from ${channel.label}`} className="rounded p-1.5 text-gray-400 hover:bg-red-400/10 hover:text-red-200 disabled:opacity-30"><Trash2 size={15} /></button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-3">
                  <SelectField
                    label={`Add a provider for ${channel.label}`}
                    value=""
                    options={[{ value: '', label: 'Choose a provider' }, ...providerOptions.filter((option) => !providers.includes(option.value))]}
                    onChange={(provider) => { if (provider) updateProviders(channel.value, [...providers, provider]); }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function RefundsEditor({ value, update }: { value: SettingsValue; update: (key: string, value: unknown) => void }) {
  const windows = asRecordArray(value.windows);
  const refundableKinds = asStringArray(value.nonRefundableKinds);
  const [newKind, setNewKind] = useState('');
  const updateWindow = (index: number, key: string, next: number) => {
    update('windows', windows.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: next } : item));
  };
  // null = the time windows decide; a number = one rate for every cancellation.
  const flat = typeof value.flatRefundPercent === 'number' ? value.flatRefundPercent : null;
  const [lastFlat, setLastFlat] = useState(flat ?? 50);
  const useFlat = flat !== null;
  const choiceClass = (selected: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${selected ? 'border-gold bg-gold/10' : 'border-border bg-surface hover:border-gold/40'}`;
  return (
    <div className="space-y-4">
      <Section title="Refund rate" description="Choose whether the refund depends on how early the customer cancels, or is the same every time.">
        <div className="grid gap-3 md:grid-cols-2">
          <label className={choiceClass(!useFlat)}>
            <input type="radio" name="refund-mode" checked={!useFlat} onChange={() => update('flatRefundPercent', null)} className="mt-0.5 h-4 w-4 accent-gold" />
            <span>
              <span className="block text-sm font-medium text-white">Depends on when they cancel</span>
              <span className="mt-1 block text-xs text-gray-400">Use the pickup-time rules below, e.g. 100% two days before, less closer to pickup.</span>
            </span>
          </label>
          <label className={choiceClass(useFlat)}>
            <input type="radio" name="refund-mode" checked={useFlat} onChange={() => update('flatRefundPercent', lastFlat)} className="mt-0.5 h-4 w-4 accent-gold" />
            <span>
              <span className="block text-sm font-medium text-white">Same rate for every cancellation</span>
              <span className="mt-1 block text-xs text-gray-400">One percentage applies no matter how early or late the customer cancels.</span>
            </span>
          </label>
        </div>
        {useFlat && (
          <div className="mt-4 max-w-xs">
            <NumberField
              label="Refund on every cancellation"
              value={flat}
              min={0}
              max={100}
              step={0.1}
              unit="%"
              onChange={(next) => { setLastFlat(next); update('flatRefundPercent', next); }}
              help="Of what the customer paid. Charges listed as never refunded are still kept back."
            />
          </div>
        )}
      </Section>
      <Section title="Refund amounts by pickup time" description={useFlat ? 'Not in use while a single refund rate is on. Your rules are kept for when you switch back.' : 'When a refund is requested, the first matching rule in this list is used. Place the strictest time windows first.'}>
        <fieldset disabled={useFlat} className={`min-w-0 space-y-3 ${useFlat ? 'opacity-50' : ''}`}>
          {windows.map((window, index) => (
            <div key={`refund-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <NumberField label="At least this many hours before pickup" value={asNumber(window.minHoursBeforePickup)} min={0} max={8760} step={0.5} unit="hours" onChange={(next) => updateWindow(index, 'minHoursBeforePickup', next)} />
              <NumberField label="Amount refunded" value={asNumber(window.refundPercent)} min={0} max={100} step={0.1} unit="%" onChange={(next) => updateWindow(index, 'refundPercent', next)} />
              <div className="flex items-end gap-1">
                <button type="button" disabled={index === 0} onClick={() => { const next = [...windows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; update('windows', next); }} aria-label={`Move refund rule ${index + 1} up`} className="inline-flex h-11 items-center rounded-lg border border-border px-3 text-gray-300 hover:border-gold/40 disabled:opacity-30"><ChevronUp size={16} /></button>
                <button type="button" disabled={index === windows.length - 1} onClick={() => { const next = [...windows]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; update('windows', next); }} aria-label={`Move refund rule ${index + 1} down`} className="inline-flex h-11 items-center rounded-lg border border-border px-3 text-gray-300 hover:border-gold/40 disabled:opacity-30"><ChevronDown size={16} /></button>
                <button type="button" disabled={windows.length <= 1} onClick={() => update('windows', windows.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove refund rule ${index + 1}`} className="inline-flex h-11 items-center rounded-lg border border-border px-3 text-gray-400 hover:border-red-400/40 hover:text-red-200 disabled:opacity-30"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          <button type="button" disabled={windows.length >= 20} onClick={() => update('windows', [...windows, { minHoursBeforePickup: 0, refundPercent: 0 }])} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-gray-200 hover:border-gold/40 hover:text-gold disabled:opacity-50"><Plus size={15} /> Add refund rule</button>
        </fieldset>
      </Section>
      <Section title="Charges that are never refunded" description="These booking charges are excluded from the refund calculation.">
        <div className="flex flex-wrap gap-2">
          {refundableKinds.map((kind) => (
            <span key={kind} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-gray-200">
              {kind.replace(/_/g, ' ')}
              <button type="button" onClick={() => update('nonRefundableKinds', refundableKinds.filter((item) => item !== kind))} aria-label={`Remove ${kind} from non-refundable charges`} className="text-gray-500 hover:text-red-200"><Trash2 size={13} /></button>
            </span>
          ))}
          {!refundableKinds.length && <p className="text-sm text-gray-500">No charges are excluded from refunds.</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <TextField label="Add a charge type" value={newKind} onChange={setNewKind} maxLength={40} help="For example: fuel, toll, or penalty." />
          <button type="button" disabled={!newKind.trim() || refundableKinds.includes(newKind.trim()) || refundableKinds.length >= 20} onClick={() => { update('nonRefundableKinds', [...refundableKinds, newKind.trim()]); setNewKind(''); }} className="mt-7 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-gold px-3 text-sm font-semibold text-black disabled:opacity-50"><Plus size={15} /> Add</button>
        </div>
      </Section>
    </div>
  );
}

function PermissionsEditor({ value, update }: { value: SettingsValue; update: (key: string, value: unknown) => void }) {
  return (
    <div className="space-y-4">
      <Section title="Who can do what" description="Choose which back-office roles can use each part of the platform. Admins keep access to platform settings to prevent lockout.">
        <TableCard>
          <Table>
            <THead>
              <Th>Access</Th>
              {roles.map((role) => <Th key={role.value} align="center" className="w-14 !px-1 sm:w-24 sm:!px-3">{role.label}</Th>)}
            </THead>
            <TBody>
              {permissionGroups.map((group) => (
                <PermissionGroupRows key={group.label} group={group} permissions={asRecord(value)} update={update} />
              ))}
            </TBody>
          </Table>
        </TableCard>
      </Section>
    </div>
  );
}

function PermissionGroupRows({
  group,
  permissions,
  update,
}: {
  group: (typeof permissionGroups)[number];
  permissions: SettingsValue;
  update: (key: string, value: unknown) => void;
}) {
  return (
    <>
      <tr className="bg-surface-raised/30">
        <th colSpan={4} scope="colgroup" className="px-5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-gold">{group.label}</th>
      </tr>
      {group.permissions.map((permission) => {
        const assigned = asStringArray(permissions[permission.key]);
        return (
          <tr key={permission.key} className="transition-colors hover:bg-white/[0.025]">
            <th scope="row" className="py-3 pl-5 pr-2 text-left font-normal sm:pr-4">
              <span className="block text-sm font-medium text-white">{permission.label}</span>
              <span className="mt-0.5 block text-xs text-gray-500">{permission.description}</span>
            </th>
            {roles.map((role) => {
              const checked = assigned.includes(role.value);
              const protectedAdminAccess = role.value === 'admin' && checked && ['settings:read', 'settings:manage'].includes(permission.key);
              return (
                <td key={role.value} className="px-1 py-3 text-center last:pr-5 sm:px-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={protectedAdminAccess}
                    aria-label={`${role.label}: ${permission.label}`}
                    title={protectedAdminAccess ? 'Admin access to settings cannot be removed here.' : undefined}
                    onChange={(event) => {
                      const next = event.target.checked ? [...assigned, role.value] : assigned.filter((item) => item !== role.value);
                      update(permission.key, next);
                    }}
                    className="h-4 w-4 accent-gold disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </td>
              );
            })}
          </tr>
        );
      })}
    </>
  );
}

export function SettingsEditor(props: SettingsEditorProps) {
  const update = (key: string, next: unknown) => props.onChange({ ...props.value, [key]: next });
  if (props.settingKey === 'booking') {
    return <BookingEditor value={props.value} update={update} states={props.states} statesLoading={props.statesLoading} statesError={props.statesError} onRetryStates={props.onRetryStates} />;
  }
  if (props.settingKey === 'pricing') {
    return <PricingEditor value={props.value} update={update} states={props.states} statesLoading={props.statesLoading} statesError={props.statesError} onRetryStates={props.onRetryStates} />;
  }
  if (props.settingKey === 'payments') return <PaymentsEditor value={props.value} update={update} />;
  if (props.settingKey === 'refunds') return <RefundsEditor value={props.value} update={update} />;
  return <PermissionsEditor value={props.value} update={update} />;
}
