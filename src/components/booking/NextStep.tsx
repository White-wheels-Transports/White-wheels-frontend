'use client';

import { CheckCircle2, CircleDashed, Headset, Loader2, MessageCircle, Receipt } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import { useChatStore } from '@/store/chat';
import type { TripStatus } from '@/types/booking';
import type { PaymentChannel, PaymentOptions } from '@/lib/api/payments';
import { PayPanel, type PayChoice } from '@/components/booking/PayPanel';

interface Props {
  status: TripStatus;
  hasQuote: boolean;
  totalKobo: number;
  balanceKobo: number;
  balanceDueAt: string | null;
  /** Draft: kept until this time without changes. */
  expiresAt: string | null;
  bookedByStaff: boolean;
  /** Courier order: our team set the price; steps and wording are about the parcel. */
  courier?: boolean;
  /** Something changed and must be fixed first (see DraftIssues): no pay button. */
  blocked?: boolean;
  /** Payment methods (card / transfer / USSD) and deposit rules from the API. */
  payOptions: PaymentOptions | undefined;
  payOptionsLoading: boolean;
  /** Pickup far enough away for a deposit. */
  depositAllowed: boolean;
  depositNote?: string | null;
  busy: boolean;
  onGetPrice: () => void;
  onPay: (option: PayChoice, channel: PaymentChannel) => void;
}

const RIDE_STEPS = ['Trip details', 'Price', 'Payment', 'Confirmed'];
/** A courier order exists only once priced, so it starts at payment. */
const COURIER_STEPS = ['Price', 'Payment', 'Picked up', 'Delivered'];
const COURIER_STEP: Record<string, number> = { pending_payment: 1, partially_paid: 1, confirmed: 2, in_progress: 3, completed: 4 };

/**
 * One clear "what's left" card: where the booking is, and the single next
 * action. A booking is only confirmed once payment is done.
 */
export function NextStep({ status, hasQuote, totalKobo, balanceKobo, balanceDueAt, expiresAt, bookedByStaff, courier = false, blocked = false, payOptions, payOptionsLoading, depositAllowed, depositNote = null, busy, onGetPrice, onPay }: Props) {
  const STEPS = courier ? COURIER_STEPS : RIDE_STEPS;
  const openChat = useChatStore((s) => s.openWidget);
  const naira = (kobo: number) => formatCurrency(kobo / 100);
  const due = balanceDueAt
    ? new Date(balanceDueAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })
    : null;

  const finished = status === 'confirmed' || status === 'in_progress' || status === 'completed';
  const stepIndex = courier ? (COURIER_STEP[status] ?? 1) : status === 'draft' ? (hasQuote ? 2 : 1) : finished ? 4 : 2;
  const closed = status === 'cancelled' || status === 'expired';

  let title: string;
  let text: string;
  let getPrice = false;
  /** Which payment the panel offers, or null when there is nothing to pay. */
  let pay: 'start' | 'balance' | null = null;
  switch (status) {
    case 'draft':
      if (!hasQuote) {
        title = 'Next: get your price';
        text = 'Check the trip details below, then get the price. Nothing is reserved until you pay.';
        getPrice = true;
      } else {
        title = 'Next: pay to confirm';
        text = `Your price is ${naira(totalKobo)}. The booking is confirmed once payment goes through.`;
        pay = 'start';
      }
      break;
    case 'pending_payment':
      title = courier ? 'Next: pay for your delivery' : 'Next: finish your payment';
      text = courier
        ? `Our team priced your parcel at ${naira(totalKobo)}. Pay to confirm and we'll arrange the pickup.`
        : 'Your vehicles are held while you pay. If the payment page closed, pay again below.';
      pay = 'start';
      break;
    case 'partially_paid':
      title = 'Next: pay the balance';
      text = `${naira(balanceKobo)} is left to pay${due ? `, due by ${due}` : ''}. Your ${courier ? 'pickup stays booked' : 'booking is held'} in the meantime.`;
      pay = 'balance';
      break;
    case 'confirmed':
      title = 'You are all set';
      text = courier
        ? "Your delivery is paid. You'll see the driver collecting your parcel here and in the chat."
        : 'Your booking is confirmed and paid. See you on pickup day.';
      break;
    case 'in_progress':
      title = courier ? 'Parcel picked up' : 'Trip in progress';
      text = courier ? 'Our driver has your parcel and is on the way to the receiver.' : 'Have a safe journey.';
      break;
    case 'completed':
      title = courier ? 'Parcel delivered' : 'Trip completed';
      text = courier ? 'Thanks for sending with White Wheels.' : 'Thanks for riding with us. You can book this trip again any time.';
      break;
    default: {
      const noun = courier ? 'courier order' : 'booking';
      title = status === 'expired' ? `This ${noun} expired` : `This ${noun} was cancelled`;
      text = `Nothing more to do here. ${courier ? 'Send a new parcel' : 'Start a new booking'}, or chat with us if something looks wrong.`;
    }
  }
  if (blocked && status === 'draft') {
    title = 'Next: update your booking';
    text = 'Something changed since this draft was made. Fix the items above, then get your price.';
    getPrice = false;
    pay = null;
  }

  return (
    <section className="rounded-3xl border border-gold/25 bg-gradient-to-br from-gold/[0.08] to-transparent p-5 sm:p-6">
      {bookedByStaff && (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-surface/80 p-3 sm:flex-row sm:items-center">
          <span className="flex items-center gap-2 text-sm font-semibold text-white">
            <Headset size={17} className="shrink-0 text-gold" /> Booked for you by our team
          </span>
          <span className="text-xs text-gray-400 sm:flex-1">Check the details, then finish the steps below.</span>
          <button
            type="button"
            onClick={() => openChat()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gold/30 px-3 py-2 text-xs font-semibold text-gold transition-colors hover:bg-gold/10"
          >
            <MessageCircle size={14} /> Questions? Chat with us
          </button>
        </div>
      )}

      {!closed && (
        <ol className="mb-5 grid grid-cols-4 gap-1.5" aria-label="Booking progress">
          {STEPS.map((label, i) => {
            const done = i < stepIndex;
            const current = i === stepIndex;
            return (
              <li key={label} className="min-w-0" aria-current={current ? 'step' : undefined}>
                <span className={cn('block h-1.5 rounded-full transition-colors duration-300', done ? 'bg-gold' : current ? 'bg-gold/50' : 'bg-border')} />
                <span className={cn('mt-1.5 flex items-center gap-1 text-[11px] sm:text-xs', done || current ? 'text-white' : 'text-gray-500')}>
                  {done ? <CheckCircle2 size={12} className="shrink-0 text-gold" /> : <CircleDashed size={12} className="shrink-0" />}
                  <span className="truncate">{label}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-gray-400">{text}</p>
          {status === 'draft' && expiresAt && (
            <p className="mt-1 text-xs text-gray-500">
              We&apos;ll keep this draft until{' '}
              {new Date(expiresAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })}.
            </p>
          )}
        </div>
        {getPrice && (
          <button
            type="button"
            onClick={onGetPrice}
            disabled={busy}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3.5 text-sm font-bold text-black transition-transform active:scale-[0.98] disabled:opacity-60 sm:w-auto"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Receipt size={16} />}
            Get my price
          </button>
        )}
      </div>
      {pay && (
        <div className="mt-5">
          <PayPanel
            options={payOptions}
            optionsLoading={payOptionsLoading}
            mode={pay}
            totalKobo={totalKobo}
            balanceKobo={balanceKobo}
            depositAllowed={depositAllowed}
            depositNote={depositNote}
            busy={busy}
            onPay={onPay}
          />
        </div>
      )}
    </section>
  );
}
