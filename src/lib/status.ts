import type { TripStatus } from '@/types/booking';

/** One wording for booking statuses everywhere (lists, detail pages, admin). */
export const BOOKING_STATUS_LABEL: Record<TripStatus, string> = {
  draft: 'Draft',
  pending_payment: 'Awaiting payment',
  partially_paid: 'Part paid',
  confirmed: 'Confirmed',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const BOOKING_STATUS_TONE: Record<TripStatus, string> = {
  draft: 'border-white/15 bg-white/5 text-gray-300',
  pending_payment: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300',
  partially_paid: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  confirmed: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  in_progress: 'border-gold/30 bg-gold/10 text-gold',
  completed: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  cancelled: 'border-red-500/30 bg-red-500/10 text-red-300',
  expired: 'border-white/10 bg-white/5 text-gray-400',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Part paid',
  paid: 'Paid in full',
  refunded: 'Refunded',
  partially_refunded: 'Part refunded',
};

/** "partially_paid" → "Partially paid" for any status word we don't have a label for. */
export const humanize = (value: string) => {
  const words = value.replaceAll('_', ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : words;
};

export const bookingStatusLabel = (status: string) => BOOKING_STATUS_LABEL[status as TripStatus] ?? humanize(status);
export const paymentStatusLabel = (status: string) => PAYMENT_STATUS_LABEL[status] ?? humanize(status);

/** "lagos" → "Lagos", "cross_river" → "Cross River". */
export const titleCase = (value: string) =>
  value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
