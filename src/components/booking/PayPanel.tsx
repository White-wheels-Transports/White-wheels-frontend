'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, CreditCard, Hash, Loader2, Lock } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import type { PaymentChannel, PaymentOptions } from '@/lib/api/payments';
import { Skeleton } from '@/components/ui/Skeleton';

export type PayChoice = 'full' | 'half' | 'balance';

const METHODS: { channel: PaymentChannel; label: string; hint: string; icon: typeof CreditCard }[] = [
  { channel: 'card', label: 'Card', hint: 'Visa, Mastercard, Verve', icon: CreditCard },
  { channel: 'bank_transfer', label: 'Bank transfer', hint: 'Pay into a one-time account', icon: Building2 },
  { channel: 'ussd', label: 'USSD', hint: 'Dial a code from your phone', icon: Hash },
];

interface Props {
  options: PaymentOptions | undefined;
  optionsLoading: boolean;
  /** `balance`: only the rest is due. Otherwise the customer picks full or deposit. */
  mode: 'start' | 'balance';
  totalKobo: number;
  balanceKobo: number;
  /** Whether a deposit is allowed for this booking (setting, pickup far enough, not courier). */
  depositAllowed: boolean;
  /** Why half payment is unavailable (shown on the disabled option); null hides the choice entirely. */
  depositNote?: string | null;
  busy: boolean;
  onPay: (option: PayChoice, channel: PaymentChannel) => void;
}

/**
 * The one place a customer pays: pick how (card, transfer, USSD) and how much
 * (full or deposit), then Pay. The backend sends each method to the provider
 * that is strongest at it and falls back to the other automatically.
 */
export function PayPanel({ options, optionsLoading, mode, totalKobo, balanceKobo, depositAllowed, depositNote = null, busy, onPay }: Props) {
  const available = useMemo(
    () => METHODS.filter((m) => options?.channels.find((c) => c.channel === m.channel)?.available),
    [options],
  );
  const [channel, setChannel] = useState<PaymentChannel | null>(null);
  const [amount, setAmount] = useState<PayChoice>(mode === 'balance' ? 'balance' : 'full');

  // Preselect the default method once options load (or if the chosen one disappears).
  useEffect(() => {
    if (!options) return;
    if (channel && available.some((m) => m.channel === channel)) return;
    const preferred = available.find((m) => m.channel === options.defaultChannel) ?? available[0];
    setChannel(preferred?.channel ?? null);
  }, [options, channel, available]);

  const naira = (kobo: number) => formatCurrency(kobo / 100);
  const depositKobo = options ? Math.round((totalKobo * options.depositPercent) / 100) : 0;
  
  const halfOn = mode === 'start' && Boolean(options?.halfPaymentAllowed);
  // Show the choice when half is possible, or when it is on but not for this booking (so the customer knows why).
  const showDeposit = halfOn && (depositAllowed || Boolean(depositNote));
  const choice: PayChoice = depositAllowed ? amount : 'full';
  const payKobo = mode === 'balance' ? balanceKobo : choice === 'half' ? depositKobo : totalKobo;

  if (optionsLoading) {
    return (
      <div role="status" aria-label="Loading payment methods" className="space-y-4 rounded-2xl border border-border bg-surface/80 p-4 sm:p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">How do you want to pay?</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[0, 1].map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-xl border border-border bg-surface-raised/50 p-3">
                <Skeleton variant="circular" className="mt-0.5 h-[18px] w-[18px] shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton variant="text" className="w-24" />
                  <Skeleton variant="text" className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="h-12 w-full" />
        <Skeleton variant="text" className="mx-auto h-2.5 w-64 max-w-full" />
      </div>
    );
  }
  if (!available.length) {
    return (
      <p className="rounded-2xl border border-orange-300/30 bg-orange-300/5 p-4 text-sm text-orange-200">
        Online payment is unavailable right now. Please try again shortly, or chat with us.
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface/80 p-4 sm:p-5">
      <fieldset>
        <legend className="text-xs font-semibold uppercase tracking-wider text-gray-500">How do you want to pay?</legend>
        <div className={cn('mt-2 grid gap-2', available.length === 3 ? 'sm:grid-cols-3' : available.length === 2 ? 'sm:grid-cols-2' : '')}>
          {available.map(({ channel: value, label, hint, icon: Icon }) => {
            const selected = channel === value;
            return (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
                  selected ? 'border-gold bg-gold/10' : 'border-border bg-surface-raised/50 hover:border-gold/40',
                )}
              >
                <input
                  type="radio"
                  name="pay-method"
                  value={value}
                  checked={selected}
                  onChange={() => setChannel(value)}
                  className="sr-only"
                />
                <Icon size={18} className={cn('mt-0.5 shrink-0', selected ? 'text-gold' : 'text-gray-400')} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{label}</span>
                  <span className="mt-0.5 block text-xs text-gray-500">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {showDeposit && (
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider text-gray-500">How much now?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {([
              { value: 'full', label: 'Pay in full', now: totalKobo, later: 0, disabled: false },
              { value: 'half', label: 'Pay half now', now: depositKobo, later: totalKobo - depositKobo, disabled: !depositAllowed },
            ] as const).map((item) => {
              const selected = choice === item.value;
              return (
                <label
                  key={item.value}
                  className={cn(
                    'flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors',
                    item.disabled
                      ? 'cursor-not-allowed border-border bg-surface-raised/30 opacity-60'
                      : selected
                        ? 'cursor-pointer border-gold bg-gold/10'
                        : 'cursor-pointer border-border bg-surface-raised/50 hover:border-gold/40',
                  )}
                >
                  <input
                    type="radio"
                    name="pay-amount"
                    value={item.value}
                    checked={selected}
                    disabled={item.disabled}
                    onChange={() => setAmount(item.value)}
                    className="sr-only"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {item.disabled ? depositNote : item.later > 0 ? `Balance later: ${naira(item.later)}` : 'Nothing left to pay'}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold text-white">{naira(item.now)}</span>
                    <span className="block text-[11px] text-gray-500">due now</span>
                  </span>
                </label>
              );
            })}
          </div>
          {choice === 'half' && (
            <p className="mt-2 text-xs text-gray-500">
              The balance of {naira(totalKobo - depositKobo)} is due {options?.balanceDueHoursBeforePickup} hours before pickup.
              We&apos;ll remind you before your trip.
            </p>
          )}
        </fieldset>
      )}

      <button
        type="button"
        onClick={() => channel && onPay(mode === 'balance' ? 'balance' : choice, channel)}
        disabled={busy || !channel}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3.5 text-sm font-bold text-black transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={15} />}
        Pay {naira(payKobo)}
      </button>
      <p className="text-center text-[11px] text-gray-500">
        You&apos;ll finish on a secure payment page, then come straight back here.
      </p>
    </div>
  );
}
