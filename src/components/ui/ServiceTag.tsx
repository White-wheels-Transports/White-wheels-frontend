import type { BookingType } from '@/types/booking';

/** Small "Ride" / "Courier" tag beside a reference. */
export function ServiceTag({ type }: { type: BookingType }) {
  return (
    <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-medium text-gray-400">
      {type === 'courier' ? 'Courier' : 'Ride'}
    </span>
  );
}
