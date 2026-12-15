import { apiClient } from './client';

export type NotificationKind =
  | 'payment_received'
  | 'balance_due'
  | 'refund_processed'
  | 'driver_assigned'
  | 'booking_update'
  | 'courier_priced'
  | 'booking_needs_driver'
  | 'refund_attention'
  | 'chat_waiting'
  | 'courier_request';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** In-app path to open. */
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  /** Unread across all pages (the badge). */
  unread: number;
}

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (unreadOnly: boolean) => ['notifications', 'list', unreadOnly] as const,
  unread: ['notifications', 'unread'] as const,
};

/** Pushed on the chat socket when a new one arrives. */
export const NOTIFICATION_EVENT = 'notification:new';

export async function listNotifications(page: number, unreadOnly: boolean): Promise<NotificationPage> {
  const { data } = await apiClient.get<{ data: NotificationPage }>('/api/v1/notifications', {
    params: { page, limit: 15, ...(unreadOnly ? { unread: true } : {}) },
  });
  return data.data;
}

export async function unreadNotificationCount(): Promise<number> {
  const { data } = await apiClient.get<{ data: { unread: number } }>('/api/v1/notifications/unread-count');
  return data.data.unread;
}

export async function setNotificationRead(id: string, read: boolean): Promise<AppNotification> {
  const { data } = await apiClient.post<{ data: AppNotification }>(`/api/v1/notifications/${id}/${read ? 'read' : 'unread'}`);
  return data.data;
}

export async function readAllNotifications(): Promise<void> {
  await apiClient.post('/api/v1/notifications/read-all');
}

export async function deleteNotification(id: string): Promise<void> {
  await apiClient.delete(`/api/v1/notifications/${id}`);
}

export async function clearReadNotifications(): Promise<void> {
  await apiClient.delete('/api/v1/notifications/read');
}
