/** Mirrors the API's chat views (backend src/chat/chat.service.ts). */

export interface ChatContact {
  id: string;
  name: string;
  online: boolean;
  lastSeenAt: string | null;
}

export interface ReplyRef {
  messageId: string;
  senderId: string;
  quote: string;
}

export interface ChatAttachment {
  id: string;
  /** Signed, large (fits 1600 px). */
  url: string;
  /** Signed, bubble size (fits 640 px). */
  thumbUrl: string;
  width: number;
  height: number;
  /** Client-only: local preview while uploading. */
  localUrl?: string;
  progress?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  attachments: ChatAttachment[];
  replyTo: ReplyRef | null;
  createdAt: string;
  /** Sent by the system on the staff member's behalf (welcome, driver details). */
  automated?: boolean;
  clientId?: string;
  /** Client-only: optimistic bubble state. */
  status?: 'sending' | 'failed';
}

export interface ConversationSummary {
  id: string;
  lastMessage: { preview: string; at: string; senderId: string } | null;
  unread: number;
  readByCounterpartAt: string | null;
  createdAt: string;
}

export interface Conversation extends ConversationSummary {
  counterpart: ChatContact;
}

export interface StaffEntry extends ChatContact {
  conversation: ConversationSummary | null;
  canMessage: boolean;
}

export interface HistoryPage {
  items: ChatMessage[]; // newest first
  hasMore: boolean;
}

export interface ConversationPage {
  items: Conversation[];
  nextBefore: string | null;
}

/** Same envelope as REST: every socket ack and pushed event uses it. */
export type Envelope<T> =
  | { success: true; message: string; data: T }
  | { success: false; message: string; error: { code: string; details?: unknown } };

// ------------------------------------------------------------- guards
// Socket events are untrusted input: check shape before touching state.

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
/** Only https image URLs reach <img src>; anything else is dropped. */
const isSafeUrl = (v: unknown): v is string => isStr(v) && v.startsWith('https://');

export function okData(payload: unknown): unknown {
  if (!isObj(payload) || payload.success !== true || !('data' in payload)) return undefined;
  return payload.data;
}

export function isMessage(v: unknown): v is ChatMessage {
  return (
    isObj(v) &&
    isStr(v.id) &&
    isStr(v.conversationId) &&
    isStr(v.senderId) &&
    isStr(v.body) &&
    isStr(v.createdAt) &&
    Array.isArray(v.attachments) &&
    v.attachments.every((a) => isObj(a) && isStr(a.id) && isSafeUrl(a.url) && isSafeUrl(a.thumbUrl)) &&
    (v.replyTo === null ||
      (isObj(v.replyTo) && isStr(v.replyTo.messageId) && isStr(v.replyTo.quote)))
  );
}

export function parseNewMessage(payload: unknown): { message: ChatMessage; senderName: string } | null {
  const d = okData(payload);
  if (!isObj(d) || !isMessage(d.message)) return null;
  return { message: d.message, senderName: isStr(d.senderName) ? d.senderName : 'Someone' };
}

export function parseTyping(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.conversationId) || !isStr(d.userId) || typeof d.typing !== 'boolean') return null;
  return { conversationId: d.conversationId, userId: d.userId, name: isStr(d.name) ? d.name : 'Someone', typing: d.typing };
}

export function parseRead(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.conversationId) || !isStr(d.readerId) || !isStr(d.readAt)) return null;
  return { conversationId: d.conversationId, readerId: d.readerId, readAt: d.readAt };
}

export function parsePresence(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.userId) || typeof d.online !== 'boolean') return null;
  return { userId: d.userId, online: d.online, lastSeenAt: isStr(d.lastSeenAt) ? d.lastSeenAt : null };
}

/** "Something changed with your draft" (an admin switched off or limited a vehicle type). */
export function parseBookingAttention(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.message) || !Array.isArray(d.bookings)) return null;
  const bookings = d.bookings.filter(
    (b): b is { id: string; reference: string } => isObj(b) && isStr(b.id) && /^[a-f0-9]{24}$/i.test(b.id) && isStr(b.reference),
  );
  return bookings.length ? { message: d.message, bookings } : null;
}

export function errorOf(payload: unknown): { code: string; message: string } | null {
  if (!isObj(payload) || payload.success !== false || !isObj(payload.error)) return null;
  return {
    code: isStr(payload.error.code) ? payload.error.code : 'UNKNOWN',
    message: isStr(payload.message) ? payload.message : 'Something went wrong',
  };
}

/** Customer: your paid booking's chat is ready (assigned) or waiting for the team (queued). */
export function parseHandover(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.bookingId) || !isStr(d.bookingReference)) return null;
  const staff = isObj(d.staff) && isStr(d.staff.name) ? { name: d.staff.name } : null;
  return {
    bookingId: d.bookingId,
    bookingReference: d.bookingReference,
    conversationId: isStr(d.conversationId) ? d.conversationId : null,
    staffName: staff?.name ?? null,
    replyBy: isStr(d.replyBy) ? d.replyBy : null,
  };
}

/** Staff: a paid customer has been handed to you. */
export function parseAssigned(payload: unknown) {
  const d = okData(payload);
  if (!isObj(d) || !isStr(d.conversationId) || !isStr(d.bookingReference)) return null;
  return {
    conversationId: d.conversationId,
    bookingReference: d.bookingReference,
    customerName: isStr(d.customerName) ? d.customerName : 'A customer',
  };
}
