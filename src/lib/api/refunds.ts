import { apiClient } from './client';
import type { Paginated } from './documents';

export type RefundStatus = 'pending' | 'processed' | 'failed' | 'pending_manual';

/** A refund as staff see it (booking detail and the attention list). */
export interface StaffRefund {
  id: string;
  reference: string;
  paymentId: string;
  /** Who took the original payment: the refund goes back through them (or by hand). */
  provider: string;
  amountKobo: number;
  status: RefundStatus | string;
  basis: string;
  policyPercent?: number | null;
  reason: string;
  createdAt: string;
  processedAt: string | null;
  checkedAt?: string | null;
  retryOf?: string | null;
  retriedBy?: string | null;
}

/** A refund with its booking and the original payment. */
export interface RefundInContext extends StaffRefund {
  booking: { id: string; reference: string; customerName: string };
  /** The payment being refunded: who took the money and how. */
  payment: {
    reference: string;
    provider: string;
    providerReference: string | null;
    channel: string | null;
    amountKobo: number;
    paidAt: string | null;
    offlineMethod: string | null;
  } | null;
  /** The provider's own id for the refund, to quote when contacting them. */
  providerRefundReference: string | null;
}

export interface AttentionRefund extends RefundInContext {
  /** failed: the provider refused it. stuck: still with the provider for too long. manual: staff pay it out. */
  problem: 'failed' | 'stuck' | 'manual';
}

/** One row of the audit list. `initiatedBy` null: the system issued it (e.g. a policy refund on cancel). */
export interface RefundHistoryRow extends RefundInContext {
  initiatedBy: { id: string; name: string; role: string | null } | null;
}

export interface RefundHistory extends Paginated<RefundHistoryRow> {
  /** Count and amount per status for the same search and dates (ignores the status filter). */
  summary: Record<RefundStatus, { count: number; amountKobo: number }>;
}

export interface RefundHistoryQuery {
  page: number;
  limit: number;
  status?: RefundStatus | '';
  search?: string;
  from?: string;
  to?: string;
}

export const refundKeys = {
  all: ['admin-refunds'] as const,
  attention: ['admin-refunds', 'attention'] as const,
  history: (q: RefundHistoryQuery) => ['admin-refunds', 'history', q] as const,
};

export async function listRefunds(q: RefundHistoryQuery): Promise<RefundHistory> {
  const params = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined));
  const { data } = await apiClient.get<{ data: RefundHistory }>('/api/v1/admin/refunds', { params });
  return data.data;
}

export async function listRefundsNeedingAttention(): Promise<AttentionRefund[]> {
  const { data } = await apiClient.get<{ data: AttentionRefund[] }>('/api/v1/admin/refunds/attention');
  return data.data;
}

export async function checkRefund(refundId: string): Promise<StaffRefund> {
  const { data } = await apiClient.post<{ data: StaffRefund }>(`/api/v1/admin/refunds/${refundId}/check`);
  return data.data;
}

export async function retryRefund(refundId: string, method: 'provider' | 'manual'): Promise<StaffRefund> {
  const { data } = await apiClient.post<{ data: StaffRefund }>(`/api/v1/admin/refunds/${refundId}/retry`, { method });
  return data.data;
}

export async function markRefundPaidOut(refundId: string): Promise<StaffRefund> {
  const { data } = await apiClient.post<{ data: StaffRefund }>(`/api/v1/admin/refunds/${refundId}/mark-processed`);
  return data.data;
}

const PROVIDER_NAMES: Record<string, string> = {
  paystack: 'Paystack',
  monnify: 'Monnify',
  offline: 'Offline (staff)',
  mock: 'Test provider',
};

export const providerName = (provider: string) => PROVIDER_NAMES[provider] ?? provider;

const CHANNEL_NAMES: Record<string, string> = {
  card: 'Card',
  bank_transfer: 'Bank transfer',
  ussd: 'USSD',
  cash: 'Cash',
  pos: 'POS',
  other: 'Other',
};

const BASIS_NAMES: Record<string, string> = {
  policy: 'Cancellation policy',
  override: 'Staff refund',
  overpayment: 'Overpayment',
  booking_closed: 'Booking closed',
};

export const basisName = (basis: string) => BASIS_NAMES[basis] ?? basis;

export const channelName = (channel: string | null) => (channel ? (CHANNEL_NAMES[channel] ?? channel) : null);
