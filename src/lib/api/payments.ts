import { apiClient } from './client';
import type { Paginated } from './documents';
import type { Booking, BookingType } from '@/types/booking';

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

/** One successful payment in the customer's history, with the order it paid for. */
export interface MyPayment extends PaymentRecord {
  bookingId: string;
  bookingReference: string;
  serviceType: BookingType;
}

export async function listMyPayments(page = 1, limit = 5): Promise<Paginated<MyPayment>> {
  const { data } = await apiClient.get<{ data: Paginated<MyPayment> }>('/api/v1/payments/mine', { params: { page, limit } });
  return data.data;
}

export type PaymentChannel = 'card' | 'bank_transfer' | 'ussd';

export interface PaymentOptions {
  defaultChannel: PaymentChannel;
  /** `available`: at least one provider is set up for it (the backend falls back between them). */
  channels: { channel: PaymentChannel; available: boolean }[];
  halfPaymentAllowed: boolean;
  depositPercent: number;
  balanceDueHoursBeforePickup: number;
}

export async function getPaymentOptions(): Promise<PaymentOptions> {
  const { data } = await apiClient.get<{ data: PaymentOptions }>('/api/v1/payments/options');
  return data.data;
}

export async function startBookingPayment(
  id: string,
  option: 'full' | 'half' | 'balance',
  channel?: PaymentChannel,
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
