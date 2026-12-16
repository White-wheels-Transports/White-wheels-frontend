import { cn } from '@/lib/utils';
import { BOOKING_STATUS_TONE, bookingStatusLabel, type StatusContext } from '@/lib/status';
import type { TripStatus } from '@/types/booking';

/** The booking status badge used on every page. */
export function BookingStatusPill({ status, className, ...context }: { status: TripStatus | string; className?: string } & StatusContext) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        // Courier "Booked" covers part paid and paid: one label, one colour.
        BOOKING_STATUS_TONE[(context.courier && status === 'partially_paid' ? 'confirmed' : status) as TripStatus] ?? BOOKING_STATUS_TONE.draft,
        className,
      )}
    >
      {bookingStatusLabel(status, context)}
    </span>
  );
}
