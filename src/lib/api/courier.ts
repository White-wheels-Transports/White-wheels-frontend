import type { ParcelSize } from '@/types/booking';
import { apiClient } from './client';

export interface CourierRequest {
  id: string;
  pickupAddress: string;
  dropoffAddress: string;
  goodsDescription: string;
  sizeCategory: ParcelSize;
  recipientName: string;
  recipientPhone: string;
  /** When the driver collects the parcel (ISO). Null on requests sent before this was asked. */
  pickupAt: string | null;
  status: 'submitted' | 'priced' | 'cancelled';
  /** Set by our team; null until then. */
  priceKobo: number | null;
  /** The booking the customer pays (created when staff set the price). */
  payment: {
    bookingId: string;
    reference: string;
    status: string;
    paymentStatus: string;
    totalKobo: number;
    paidKobo: number;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCourierRequest extends CourierRequest {
  requestedBy: { id: string; name: string; email: string; phone: string | null } | null;
}

export interface CreateCourierRequestDto {
  pickupAddress: string;
  dropoffAddress: string;
  goodsDescription: string;
  sizeCategory: ParcelSize;
  recipientName: string;
  recipientPhone: string;
  /** ISO date-time; at least the booking lead time from now. */
  pickupAt: string;
}

export async function createCourierRequest(dto: CreateCourierRequestDto): Promise<CourierRequest> {
  const { data } = await apiClient.post('/api/v1/courier-requests', dto);
  return data.data as CourierRequest;
}

export async function listCourierRequests(): Promise<{ items: CourierRequest[]; total: number }> {
  const { data } = await apiClient.get('/api/v1/courier-requests', { params: { limit: 10 } });
  return data.data as { items: CourierRequest[]; total: number };
}

export async function listAdminCourierRequests(page = 1, limit = 20): Promise<{
  items: AdminCourierRequest[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}> {
  const { data } = await apiClient.get('/api/v1/admin/courier-requests', {
    params: { page, limit },
  });
  return data.data as {
    items: AdminCourierRequest[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/** Staff set (or, while unpaid, change) the price. The customer then pays in their app. */
export async function setCourierPrice(id: string, amountKobo: number): Promise<CourierRequest> {
  const { data } = await apiClient.post(`/api/v1/admin/courier-requests/${id}/price`, { amountKobo });
  return data.data as CourierRequest;
}

/**
 * Normalises Nigerian numbers to E.164 (what the API accepts):
 * "0801 234 5678" -> "+2348012345678", "234801..." -> "+234801...".
 * Returns null if the result still isn't a valid E.164 number.
 */
export function toE164(raw: string): string | null {
  let digits = raw.replace(/[\s\-().]/g, '');
  if (/^0\d{10}$/.test(digits)) digits = `+234${digits.slice(1)}`;
  else if (/^234\d{10}$/.test(digits)) digits = `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
