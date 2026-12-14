import { apiClient } from './client';

export type ProviderName = 'paystack' | 'monnify';
export type TxOutcome = 'success' | 'failed' | 'pending' | 'abandoned' | 'reversed';

/** What our own records say about the transaction (null: we have no payment with that reference). */
export interface OurPayment {
  paymentId: string;
  status: string;
  amountKobo: number;
  refundedKobo: number;
  booking: { id: string; reference: string; customerName: string } | null;
}

/** A transaction read live from Paystack or Monnify (White Wheels stores none of this). */
export interface ProviderTransaction {
  provider: ProviderName;
  reference: string;
  providerReference: string | null;
  outcome: TxOutcome;
  providerStatus: string;
  message: string | null;
  amountKobo: number | null;
  feesKobo: number | null;
  currency: string | null;
  channel: string | null;
  paymentDetail: string | null;
  customerEmail: string | null;
  customerName: string | null;
  createdAt: string | null;
  paidAt: string | null;
  ours: OurPayment | null;
  /** The provider and our records disagree (e.g. charged but not credited). */
  mismatch: boolean;
}

export interface ProviderTransactionDetail extends ProviderTransaction {
  history: { at: string | null; type: string; message: string }[];
}

export interface ProviderTransactionPage {
  items: ProviderTransaction[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  /** Only the newest N records could be searched for this status filter. */
  searchedLatest?: number;
}

export interface ProviderTransactionQuery {
  provider: ProviderName;
  page: number;
  limit: number;
  outcome?: TxOutcome | '';
  email?: string;
  from?: string;
  to?: string;
}

export const providerTxKeys = {
  all: ['provider-transactions'] as const,
  providers: ['provider-transactions', 'providers'] as const,
  list: (q: ProviderTransactionQuery) => ['provider-transactions', 'list', q] as const,
  lookup: (reference: string) => ['provider-transactions', 'lookup', reference] as const,
};

export async function listLookupProviders(): Promise<ProviderName[]> {
  const { data } = await apiClient.get<{ data: { providers: ProviderName[] } }>('/api/v1/admin/provider-transactions/providers');
  return data.data.providers;
}

export async function listProviderTransactions(q: ProviderTransactionQuery): Promise<ProviderTransactionPage> {
  const params = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined));
  const { data } = await apiClient.get<{ data: ProviderTransactionPage }>('/api/v1/admin/provider-transactions', { params });
  return data.data;
}

export async function lookupProviderTransaction(
  reference: string,
): Promise<{ matches: ProviderTransactionDetail[]; unavailable: ProviderName[] }> {
  const { data } = await apiClient.get<{ data: { matches: ProviderTransactionDetail[]; unavailable: ProviderName[] } }>(
    '/api/v1/admin/provider-transactions/lookup',
    { params: { reference } },
  );
  return data.data;
}

export const OUTCOME_LABEL: Record<TxOutcome, string> = {
  success: 'Paid',
  failed: 'Failed',
  pending: 'In progress',
  abandoned: 'Not completed',
  reversed: 'Reversed',
};

export const OUTCOME_TONE: Record<TxOutcome, string> = {
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  failed: 'border-red-500/30 bg-red-500/10 text-red-300',
  pending: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  abandoned: 'border-white/15 bg-white/5 text-gray-400',
  reversed: 'border-violet-400/30 bg-violet-400/10 text-violet-200',
};

/** Our payment status in plain words. */
export const OUR_STATUS_LABEL: Record<string, string> = {
  initializing: 'Starting',
  pending: 'Awaiting payment',
  success: 'Credited',
  failed: 'Failed',
  abandoned: 'Closed unpaid',
  review: 'Needs review',
};

/** What staff can tell the customer, based on the provider's answer and ours. */
export function disputeAdvice(tx: ProviderTransaction): string {
  const ours = tx.ours;
  if (!ours) return 'This transaction is not linked to any White Wheels booking (it may be from another app on the same account).';
  if (tx.mismatch && tx.outcome === 'success')
    return 'The customer was charged but the booking has not been credited yet. Re-check below to credit it; do not ask them to pay again.';
  if (tx.mismatch) return 'We credited this payment but the provider no longer shows it as paid. Check with the provider before telling the customer anything.';
  if (tx.outcome === 'success' && ours.refundedKobo > 0) return 'Paid and credited; part or all of it has since been refunded (see the Refunds page).';
  if (tx.outcome === 'success') return 'Paid and credited to the booking. The customer has a receipt for it.';
  if (tx.outcome === 'reversed') return 'The provider reversed this payment (usually our refund). Any money goes back to the customer through their bank.';
  if (tx.outcome === 'abandoned') return 'The customer opened checkout but did not finish, so no money was taken. If they were debited, ask for the bank alert: the bank will reverse it.';
  if (tx.outcome === 'failed') return 'The payment failed, so no money was taken. The provider’s reason is shown; the customer can try again or use another method.';
  return 'Still in progress at the provider. It settles on its own; check again in a few minutes.';
}
