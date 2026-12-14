import { apiClient } from './client';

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
  reason: string;
  createdAt: string;
  processedAt: string | null;
  checkedAt?: string | null;
  retryOf?: string | null;
  retriedBy?: string | null;
}

export interface AttentionRefund extends StaffRefund {
  booking: { id: string; reference: string };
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
  /** failed: the provider refused it. stuck: still with the provider for too long. manual: staff pay it out. */
  problem: 'failed' | 'stuck' | 'manual';
}

export const refundKeys = {
  attention: ['admin-refunds', 'attention'] as const,
};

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

export const channelName = (channel: string | null) => (channel ? (CHANNEL_NAMES[channel] ?? channel) : null);
