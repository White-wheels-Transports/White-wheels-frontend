import { apiClient } from './client';
import type { Booking } from '@/types/booking';

export interface PaymentRecord {
  id: string;
  reference: string;
  provider: string;
  type: string;
  channel: string | null;
  amountKobo: number;
  currency: string;
  status: string;
  isFallback: boolean;
  authorizationUrl: string | null;
  refundedKobo: number;
  paidAt: string | null;
  failureReason: string | null;
  offline: { method: string; externalReference: string | null; note: string | null } | null;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  reference: string;
  amountKobo: number;
  status: string;
  basis: string;
  reason: string;
  createdAt: string;
  processedAt: string | null;
}

export async function listBookingPayments(id: string): Promise<{ payments: PaymentRecord[]; refunds: RefundRecord[] }> {
  const { data } = await apiClient.get<{ data: { payments: PaymentRecord[]; refunds: RefundRecord[] } }>(
    `/api/v1/bookings/${id}/payments`,
  );
  return data.data;
}

export async function startBookingPayment(
  id: string,
  option: 'full' | 'half' | 'balance',
  channel?: 'card' | 'bank_transfer' | 'ussd',
): Promise<{ payment: PaymentRecord; booking: Booking }> {
  const { data } = await apiClient.post<{ data: { payment: PaymentRecord; booking: Booking } }>(
    `/api/v1/bookings/${id}/payments`,
    { option, ...(channel ? { channel } : {}) },
  );
  return data.data;
}

export async function verifyPayment(reference: string): Promise<{ payment: PaymentRecord; booking: Booking }> {
  const { data } = await apiClient.post<{ data: { payment: PaymentRecord; booking: Booking } }>(
    `/api/v1/payments/${encodeURIComponent(reference)}/verify`,
  );
  return data.data;
}

export async function previewBookingRefund(id: string): Promise<{
  amountPaidKobo: number;
  refundPercent: number;
  refundKobo: number;
  nonRefundableKobo: number;
}> {
  const { data } = await apiClient.get<{ data: {
    amountPaidKobo: number;
    refundPercent: number;
    refundKobo: number;
    nonRefundableKobo: number;
  } }>(`/api/v1/bookings/${id}/refund-preview`);
  return data.data;
}

export async function reopenBooking(id: string): Promise<Booking> {
  const { data } = await apiClient.post<{ data: Booking }>(`/api/v1/bookings/${id}/reopen`);
  return data.data;
}
