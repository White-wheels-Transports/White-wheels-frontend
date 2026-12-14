import { apiClient } from '@/lib/api/client';
import type { ChatAttachment, Conversation, ConversationPage, HistoryPage, StaffEntry } from '@/lib/chat/types';

export const CHAT_HISTORY_PAGE = 40;

export async function getChatStaff(): Promise<StaffEntry[]> {
  const { data } = await apiClient.get<{ data: StaffEntry[] }>('/api/v1/chat/staff');
  return data.data;
}

export async function listConversations(before?: string): Promise<ConversationPage> {
  const { data } = await apiClient.get<{ data: ConversationPage }>('/api/v1/chat/conversations', {
    params: before ? { before } : undefined,
  });
  return data.data;
}

export async function getConversation(id: string): Promise<Conversation> {
  const { data } = await apiClient.get<{ data: Conversation }>(`/api/v1/chat/conversations/${encodeURIComponent(id)}`);
  return data.data;
}

export async function openConversation(staffId: string): Promise<Conversation> {
  const { data } = await apiClient.post<{ data: Conversation }>('/api/v1/chat/conversations', { staffId });
  return data.data;
}

export async function getHistory(conversationId: string, before?: string): Promise<HistoryPage> {
  const { data } = await apiClient.get<{ data: HistoryPage }>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    { params: { limit: CHAT_HISTORY_PAGE, ...(before ? { before } : {}) } },
  );
  return data.data;
}

export async function getUnread(): Promise<{ unread: number; conversations: number }> {
  const { data } = await apiClient.get<{ data: { unread: number; conversations: number } }>('/api/v1/chat/unread');
  return data.data;
}

export const CHAT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const CHAT_MAX_IMAGES = 4;
export const CHAT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export async function uploadChatImage(
  conversationId: string,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<ChatAttachment> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await apiClient.post<{ data: ChatAttachment }>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/attachments`,
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => e.total && onProgress?.(e.loaded / e.total),
    },
  );
  return data.data;
}

export interface SharedMedia extends ChatAttachment {
  messageId: string;
  senderId: string;
  createdAt: string;
}

export async function getSharedMedia(conversationId: string, before?: string) {
  const { data } = await apiClient.get<{ data: { items: SharedMedia[]; nextBefore: string | null } }>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/media`,
    { params: before ? { before } : undefined },
  );
  return data.data;
}

export const chatKeys = {
  all: ['chat'] as const,
  staff: ['chat', 'staff'] as const,
  conversations: ['chat', 'conversations'] as const,
  conversation: (id: string) => ['chat', 'conversation', id] as const,
  history: (id: string) => ['chat', 'history', id] as const,
  unread: ['chat', 'unread'] as const,
  media: (id: string) => ['chat', 'media', id] as const,
};

// ------------------------------------------------- booking chat handover

/** Who is looking after a paid booking in chat (backend chat-handover.service.ts). */
export interface BookingChat {
  bookingId: string;
  bookingReference: string;
  /** none: not paid yet, so nobody has been handed the chat. */
  status: 'assigned' | 'queued' | 'none';
  conversationId: string | null;
  staff: { id: string; name: string } | null;
  /** When queued: when the customer can expect a reply. */
  replyBy: string | null;
}

export async function getBookingChat(bookingId: string): Promise<BookingChat> {
  const { data } = await apiClient.get<{ data: BookingChat }>(`/api/v1/chat/bookings/${encodeURIComponent(bookingId)}`);
  return data.data;
}

/** Paid customers waiting for a staff member (nobody was online when they paid). */
export interface QueuedChat {
  id: string;
  bookingId: string;
  bookingReference: string;
  customerName: string;
  queuedAt: string;
  replyBy: string | null;
}

export async function getChatQueue(): Promise<QueuedChat[]> {
  const { data } = await apiClient.get<{ data: QueuedChat[] }>('/api/v1/chat/queue');
  return data.data;
}

export async function claimQueuedChat(id: string): Promise<{ conversationId: string }> {
  const { data } = await apiClient.post<{ data: { conversationId: string } }>(
    `/api/v1/chat/queue/${encodeURIComponent(id)}/claim`,
  );
  return data.data;
}

export const handoverKeys = {
  booking: (bookingId: string) => ['chat', 'booking', bookingId] as const,
  queue: ['chat', 'queue'] as const,
};
