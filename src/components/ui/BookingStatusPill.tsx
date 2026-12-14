import { cn } from '@/lib/utils';
import { BOOKING_STATUS_TONE, bookingStatusLabel } from '@/lib/status';
import type { TripStatus } from '@/types/booking';

/** The booking status badge used on every page. */
export function BookingStatusPill({ status, className }: { status: TripStatus | string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        BOOKING_STATUS_TONE[status as TripStatus] ?? BOOKING_STATUS_TONE.draft,
        className,
      )}
    >
      {bookingStatusLabel(status)}
    </span>
  );
}
