'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardCopy, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { fleetKeys, getBookingAssignments } from '@/lib/api/fleet';
import { formatDateTime } from '@/lib/utils';
import { PARCEL_SIZE_LABEL, type AdminBookingDetail } from '@/types/booking';

type Booking = AdminBookingDetail['booking'];

/**
 * The courier job sheet as plain text, for the driver: copy it, or open it in
 * WhatsApp addressed to the assigned driver. Uses the same assignments query as
 * the Driver & vehicle panel, so nothing extra is fetched.
 */
export function JobSheetActions({ booking }: { booking: Booking }) {
  const assignments = useQuery({ queryKey: fleetKeys.booking(booking.id), queryFn: () => getBookingAssignments(booking.id) });
  const assigned = assignments.data?.active[0];
  const parcel = booking.courier;

  const sheet = [
    `White Wheels courier job ${booking.reference}`,
    `Pickup: ${formatDateTime(booking.pickupDate, 'time to be confirmed')}`,
    `From: ${booking.pickupLocation ?? 'Not provided'}`,
    `To: ${booking.dropoffLocation ?? 'Not provided'}`,
    ...(parcel
      ? [
          `Parcel: ${parcel.goodsDescription} (${PARCEL_SIZE_LABEL[parcel.sizeCategory] ?? parcel.sizeCategory})`,
          `Receiver: ${parcel.recipientName}, ${parcel.recipientPhone}`,
        ]
      : []),
    `Sender: ${booking.customer.name || 'Customer'}${booking.customer.phone ? `, ${booking.customer.phone}` : ''}`,
    ...(assigned
      ? [`Driver: ${assigned.driver.name}, ${assigned.driver.phone}`, `Vehicle: ${assigned.vehicle.plate} (${assigned.vehicle.colour} ${assigned.vehicle.model ?? assigned.vehicle.typeName})`]
      : []),
  ].join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sheet);
      toast.success('Job details copied');
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };
  const whatsapp = assigned ? `https://wa.me/${assigned.driver.phone.replace(/\D/g, '')}?text=${encodeURIComponent(sheet)}` : null;

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white hover:border-gold/50">
        <ClipboardCopy size={14} /> Copy job details
      </button>
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10">
          <MessageCircle size={14} /> Send to {assigned!.driver.name.split(' ')[0]} on WhatsApp
        </a>
      )}
    </div>
  );
}
