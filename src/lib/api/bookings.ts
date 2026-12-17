import { apiClient } from './client';
import type {
  AdminBookingDetail,
  AdminBookingRow,
  Booking,
  CreateBookingDto,
  QuoteLineItem,
  TripStatus,
} from '@/types/booking';

export interface BookingsQuery {
  page?: number;
  limit?: number;
  status?: Booking['status'];
  scope?: 'active' | 'past' | 'drafts';
}

export interface AdminBookingsQuery {
  page?: number;
  /** The previous response's nextCursor (keyset paging; takes precedence over page). */
  cursor?: string;
  limit?: number;
  status?: TripStatus;
  search?: string;
  sortBy?: 'createdAt' | 'pickupDate' | 'totalAmount' | 'amountPaid' | 'balanceDue';
  order?: 'asc' | 'desc';
}

export interface CustomerQuote {
  totalKobo: number;
  subtotalKobo: number;
  adjustmentsKobo: number;
  serviceFeeKobo: number;
  taxKobo: number;
  lineItems: QuoteLineItem[];
  lockedUntil: string | null;
}

export interface CustomerBookingDetail extends Booking {
  quote: CustomerQuote | null;
}

export async function listAdminBookings(query: AdminBookingsQuery = {}) {
  const { data } = await apiClient.get<{
    data: {
      items: AdminBookingRow[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      /** Pass back as `cursor` for the next page; null on the last page. */
      nextCursor: string | null;
    };
  }>('/api/v1/admin/bookings', { params: query });
  return data.data;
}

export async function getAdminBooking(id: string): Promise<AdminBookingDetail> {
  const { data } = await apiClient.get<{ data: AdminBookingDetail }>(`/api/v1/admin/bookings/${id}`);
  return data.data;
}

export async function createAdminBooking(input: Record<string, unknown>) {
  const { data } = await apiClient.post(`/api/v1/admin/bookings`, input);
  return data.data;
}

export async function updateAdminBooking(id: string, input: Record<string, unknown>) {
  const { data } = await apiClient.patch(`/api/v1/admin/bookings/${id}`, input);
  return data.data;
}

export async function quoteAdminBooking(id: string) {
  const { data } = await apiClient.post(`/api/v1/admin/bookings/${id}/quote`);
  return data.data;
}

export async function createBooking(dto: CreateBookingDto): Promise<Booking> {
  const res = await apiClient.post<{ success: boolean; data: Booking; message: string }>(
    '/api/v1/bookings',
    dto,
  );
  return res.data.data;
}

export async function listBookings(query?: BookingsQuery) {
  const res = await apiClient.get<{
    success: boolean;
    data: { items: Booking[]; total: number; page: number; limit: number };
  }>('/api/v1/bookings', { params: query });
  return res.data;
}

export async function getBooking(id: string) {
  const { data } = await apiClient.get<{ data: CustomerBookingDetail }>(
    `/api/v1/bookings/${id}`,
  );
  return data.data;
}

export async function updateBooking(id: string, patch: Partial<CreateBookingDto>) {
  const { data } = await apiClient.patch<{ data: Booking }>(`/api/v1/bookings/${id}`, patch);
  return data.data;
}

export async function quoteBooking(id: string) {
  const { data } = await apiClient.post<{
    data: { booking: Booking; quote: CustomerQuote };
  }>(`/api/v1/bookings/${id}/quote`);
  return data.data;
}

export async function rebookBooking(id: string) {
  const { data } = await apiClient.post<{ data: Booking }>(`/api/v1/bookings/${id}/rebook`);
  return data.data;
}

export async function exportAdminBookings(query: AdminBookingsQuery = {}): Promise<Blob> {
  const { data } = await apiClient.get('/api/v1/admin/bookings/export.csv', {
    params: query,
    responseType: 'blob',
  });
  return data as Blob;
}

export async function updateAdminBookingStatus(
  id: string,
  payload: { status: 'in_progress' | 'completed' | 'cancelled'; reason: string; refundOverrideKobo?: number },
) {
  const { data } = await apiClient.patch(`/api/v1/admin/bookings/${id}/status`, payload);
  return data.data;
}

export async function adjustAdminBookingPrice(
  id: string,
  payload: { type: 'discount' | 'surcharge' | 'override'; amountKobo: number; kind?: 'toll' | 'fuel' | 'penalty' | 'other'; reason: string },
) {
  const { data } = await apiClient.post(`/api/v1/admin/bookings/${id}/price-adjustments`, payload);
  return data.data;
}

export async function recordOfflinePayment(
  id: string,
  /** The server works out the amount from the option (full, half deposit, or the balance). */
  payload: { option: 'full' | 'half' | 'balance'; method: 'cash' | 'bank_transfer' | 'pos' | 'other'; externalReference?: string; note?: string },
) {
  const { data } = await apiClient.post(`/api/v1/admin/bookings/${id}/offline-payments`, payload);
  return data.data;
}

export async function issueAdminRefund(
  id: string,
  payload: { amountKobo: number; reason: string },
) {
  const { data } = await apiClient.post(`/api/v1/admin/bookings/${id}/refunds`, payload);
  return data.data;
}

export async function markRefundProcessed(refundId: string) {
  const { data } = await apiClient.post(`/api/v1/admin/refunds/${refundId}/mark-processed`);
  return data.data;
}

export async function cancelBooking(id: string, reason?: string) {
  const res = await apiClient.patch<{ success: boolean; message: string }>(
    `/api/v1/bookings/${id}/cancel`,
    reason ? { reason } : {},
  );
  return res.data;
}

/** What a customer may book alone; bigger groups are arranged by staff (chat). */
export async function getBookingLimits(): Promise<{ maxPassengersPerBooking: number }> {
  const { data } = await apiClient.get<{ data: { maxPassengersPerBooking: number } }>('/api/v1/bookings/limits');
  return data.data;
}

export interface CustomerMatch {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
}

/** Booking desk: find a customer account to book for (2+ characters). */
export async function searchCustomers(search: string): Promise<CustomerMatch[]> {
  const { data } = await apiClient.get<{ data: CustomerMatch[] }>('/api/v1/admin/customers', { params: { search } });
  return data.data;
}
