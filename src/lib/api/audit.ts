import { apiClient } from './client';

export const AUDIT_CATEGORIES = [
  ['payments', 'Payments'],
  ['documents', 'Receipts & invoices'],
  ['chat', 'Chat'],
  ['fleet', 'Drivers & assignments'],
  ['bookings', 'Bookings'],
  ['refunds', 'Refunds'],
  ['jobs', 'Background tasks'],
  ['users', 'Users'],
  ['settings', 'Settings'],
  ['auth', 'Sign-ins'],
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number][0];

export interface AuditLine {
  id: string;
  event: string;
  category: string;
  /** Plain-English description, e.g. "Sola assigned Musa (LND 123 AB) to booking WW-…". */
  sentence: string;
  actor: { id: string; name: string } | null;
  booking: { id: string; reference: string; serviceType: 'ride' | 'courier' } | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditQuery {
  page?: number;
  limit?: number;
  /** Booking reference, or part of one. */
  booking?: string;
  actorId?: string;
  driverId?: string;
  category?: AuditCategory;
  from?: string;
  to?: string;
}

export interface AuditPage {
  items: AuditLine[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export async function getAuditTrail(q: AuditQuery): Promise<AuditPage> {
  const params = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''));
  const { data } = await apiClient.get<{ data: AuditPage }>('/api/v1/admin/audit', { params });
  return data.data;
}
