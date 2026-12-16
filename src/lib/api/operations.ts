import { apiClient } from './client';

export interface MetricsSummary {
  range: { from: string; to: string; groupBy: 'day' | 'week' | 'month'; timezone: string };
  currency: 'NGN';
  revenue: {
    collectedKobo: number;
    successfulPayments: number;
    refundedKobo: number;
    processedRefunds: number;
    netRevenueKobo: number;
    outstandingBalanceKobo: number;
    partPaidBookings: number;
    bookedValueKobo: number;
  };
  bookings: {
    byStatus: Record<string, number>;
    created: number;
    createdByStaff: number;
    conversionRatePercent: number;
    cancellationRatePercent: number;
    averageBookingValueKobo: number;
    fromBookAgain: number;
  };
  breakdowns: {
    topRoutes: { origin: string; destination: string; bookings: number; bookedValueKobo: number; netCollectedKobo: number }[];
  };
  trends: {
    period: string;
    collectedKobo: number;
    refundedKobo: number;
    netRevenueKobo: number;
    bookingsCreated: number;
    bookingsBooked: number;
    bookingsCancelled: number;
  }[];
}

export interface OperationsSnapshot {
  upcomingNext7Days: {
    count: number;
    items: {
      id: string;
      reference: string;
      type: 'ride' | 'courier';
      status: string;
      customer: string;
      customerPhone: string | null;
      /** Slug, or "mixed" when the booking has several vehicle types. */
      vehicleType: string | null;
      vehicles?: { slug: string; name: string; quantity: number | null }[];
      quantity: number | null;
      route: string;
      pickupDate: string | null;
      balanceDue: number;
    }[];
  };
  utilisation: {
    day: string;
    vehicleType: string;
    committed: number;
    fleetLimit: number | null;
    utilisationPercent: number | null;
  }[];
  balancesDueSoon: {
    id: string;
    reference: string;
    customer: string;
    customerPhone: string | null;
    balanceDue: number;
    balanceDueAt: string | null;
    pickupDate: string | null;
  }[];
}

export async function getMetricsSummary(params: { from?: string; to?: string; groupBy?: 'day' | 'week' | 'month' } = {}): Promise<MetricsSummary> {
  const { data } = await apiClient.get<{ data: MetricsSummary }>('/api/v1/admin/metrics/summary', { params });
  return data.data;
}

export async function getMetricsTrends(params: { from?: string; to?: string; groupBy?: 'day' | 'week' | 'month' } = {}): Promise<MetricsSummary['trends']> {
  const { data } = await apiClient.get<{ data: MetricsSummary['trends'] }>('/api/v1/admin/metrics/trends', { params });
  return data.data;
}

export async function getOperationsSnapshot(): Promise<OperationsSnapshot> {
  const { data } = await apiClient.get<{ data: OperationsSnapshot }>('/api/v1/admin/metrics/operations');
  return data.data;
}

export type SettingKey = 'pricing' | 'booking' | 'payments' | 'refunds' | 'permissions';

export interface SettingView {
  key: SettingKey;
  value: Record<string, unknown>;
  version: number;
  updatedAt: string | null;
}

export async function listSettings(): Promise<SettingView[]> {
  const { data } = await apiClient.get<{ data: SettingView[] }>('/api/v1/admin/settings');
  return data.data;
}

export async function getSetting(key: SettingKey): Promise<SettingView> {
  const { data } = await apiClient.get<{ data: SettingView }>(`/api/v1/admin/settings/${key}`);
  return data.data;
}

export async function updateSetting(key: SettingKey, value: Record<string, unknown>): Promise<SettingView> {
  const { data } = await apiClient.patch<{ data: SettingView }>(`/api/v1/admin/settings/${key}`, { value });
  return data.data;
}
