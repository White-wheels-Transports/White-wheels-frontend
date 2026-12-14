'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, Headset, MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { chatKeys, getUnread, handoverKeys } from '@/lib/api/chat';
import { applyToLists, setReadMarks, setStaffPresence, upsertMessage } from '@/lib/chat/cache';
import { startChatSocket, stopChatSocket } from '@/lib/chat/socket';
import {
  parseAssigned,
  parseBookingAttention,
  parseHandover,
  parseNewMessage,
  parsePresence,
  parseRead,
  parseTyping,
} from '@/lib/chat/types';
import { useAuthStore } from '@/store/auth';
import { TYPING_TTL_MS, useChatStore } from '@/store/chat';

/**
 * Keeps one chat socket open while signed in and turns its events into cache
 * updates, typing indicators and toasts. Mounted once per workspace layout.
 * `onOpen` decides where clicking a toast goes (widget for customers, inbox for staff).
 */
export function ChatProvider({ children, onOpen }: { children: ReactNode; onOpen: (conversationId: string) => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const userId = useAuthStore((s) => s.user?.id);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  useQuery({ queryKey: chatKeys.unread, queryFn: getUnread, enabled: Boolean(userId), staleTime: 30_000 });

  useEffect(() => {
    if (!userId) return;
    const socket = startChatSocket();
    const store = useChatStore.getState;
    const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const isViewing = (conversationId: string) =>
      store().activeConversationId === conversationId && document.visibilityState === 'visible';

    const onConnect = () => {
      store().setConnected(true);
      // Catch up on anything sent while we were disconnected.
      void qc.invalidateQueries({ queryKey: chatKeys.all });
    };
    const onDisconnect = () => store().setConnected(false);

    const onMessage = (payload: unknown) => {
      const parsed = parseNewMessage(payload);
      if (!parsed) return;
      const { message, senderName } = parsed;
      const incoming = message.senderId !== userId;
      const viewing = isViewing(message.conversationId);
      // Never show our own optimistic id to others' tabs as "sending".
      upsertMessage(qc, incoming ? { ...message, clientId: undefined } : message);
      const known = applyToLists(qc, message, { incoming, viewing });
      if (!known) void qc.invalidateQueries({ queryKey: chatKeys.conversations });
      if (!incoming) return;

      store().setTyping(message.conversationId, senderName, false);
      toast.dismiss(`typing-${message.conversationId}`);
      if (!viewing) {
        qc.setQueryData<{ unread: number; conversations: number }>(chatKeys.unread, (old) =>
          old ? { ...old, unread: old.unread + 1 } : old,
        );
        toast(
          (t) => (
            <button
              type="button"
              className="flex max-w-xs items-start gap-2 text-left"
              onClick={() => {
                toast.dismiss(t.id);
                onOpenRef.current(message.conversationId);
              }}
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-gold">{senderName}</span>
                <span className="line-clamp-2 block text-sm">{message.body}</span>
              </span>
            </button>
          ),
          { id: `msg-${message.conversationId}`, icon: <MessageCircle size={18} className="text-gold" />, duration: 5000 },
        );
      }
    };

    const onTyping = (payload: unknown) => {
      const t = parseTyping(payload);
      if (!t || t.userId === userId) return;
      store().setTyping(t.conversationId, t.name, t.typing);
      clearTimeout(typingTimers.get(t.conversationId));
      if (!t.typing) {
        toast.dismiss(`typing-${t.conversationId}`);
        return;
      }
      typingTimers.set(
        t.conversationId,
        setTimeout(() => store().setTyping(t.conversationId, t.name, false), TYPING_TTL_MS),
      );
      // One toast per chat, refreshed in place (no stacking), only when that chat isn't open.
      if (!isViewing(t.conversationId)) {
        toast(
          (tt) => (
            <button
              type="button"
              className="flex items-center gap-2 text-sm"
              onClick={() => {
                toast.dismiss(tt.id);
                onOpenRef.current(t.conversationId);
              }}
            >
              <span className="font-semibold">{t.name}</span> is typing
              <span className="chat-typing-dots" aria-hidden="true"><span /><span /><span /></span>
            </button>
          ),
          { id: `typing-${t.conversationId}`, duration: 4000, icon: <MessageCircle size={18} className="text-gold" /> },
        );
      }
    };

    const onRead = (payload: unknown) => {
      const r = parseRead(payload);
      if (!r) return;
      if (r.readerId === userId) {
        setReadMarks(qc, r.conversationId, 'mine', r.readAt);
        void qc.invalidateQueries({ queryKey: chatKeys.unread });
      } else {
        setReadMarks(qc, r.conversationId, 'theirs', r.readAt);
      }
    };

    const onPresence = (payload: unknown) => {
      const p = parsePresence(payload);
      if (p) setStaffPresence(qc, p.userId, p.online, p.lastSeenAt);
    };

    // An admin changed a vehicle type one of my drafts uses: refresh and say so.
    const onBookingAttention = (payload: unknown) => {
      const a = parseBookingAttention(payload);
      if (!a) return;
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: ['customer-booking'] });
      toast(
        (t) => (
          <button
            type="button"
            className="max-w-xs text-left text-sm"
            onClick={() => {
              toast.dismiss(t.id);
              router.push(a.bookings.length === 1 ? `/bookings/${a.bookings[0].id}` : '/bookings');
            }}
          >
            <span className="block font-semibold">Your booking needs a quick update</span>
            <span className="block opacity-80">{a.message}</span>
            <span className="mt-1 block text-xs font-semibold text-gold">Tap to review</span>
          </button>
        ),
        { id: 'booking-attention', duration: 12_000, icon: <AlertTriangle size={18} className="text-orange-400" /> },
      );
    };

    // Customer: the chat for a booking they just paid is ready, or queued.
    const onHandover = (payload: unknown) => {
      const h = parseHandover(payload);
      if (!h) return;
      void qc.invalidateQueries({ queryKey: handoverKeys.booking(h.bookingId) });
      void qc.invalidateQueries({ queryKey: chatKeys.conversations });
      const conversationId = h.conversationId;
      if (!conversationId) return; // queued: the booking page shows the expected reply time
      if (store().widgetOpen && store().bookingId === h.bookingId) {
        store().openWidget({ conversationId, bookingId: h.bookingId });
        return;
      }
      toast(
        (t) => (
          <button
            type="button"
            className="max-w-xs text-left text-sm"
            onClick={() => {
              toast.dismiss(t.id);
              store().openWidget({ conversationId, bookingId: h.bookingId });
            }}
          >
            <span className="block font-semibold">{h.staffName ?? 'Our team'} is looking after {h.bookingReference}</span>
            <span className="mt-1 block text-xs font-semibold text-gold">Open chat</span>
          </button>
        ),
        { id: `handover-${h.bookingId}`, duration: 10_000, icon: <Headset size={18} className="text-gold" /> },
      );
    };

    // Staff: a paid customer was handed to me (automatically or from the queue).
    const onAssigned = (payload: unknown) => {
      const a = parseAssigned(payload);
      if (!a) return;
      void qc.invalidateQueries({ queryKey: chatKeys.conversations });
      void qc.invalidateQueries({ queryKey: handoverKeys.queue });
      toast(
        (t) => (
          <button
            type="button"
            className="max-w-xs text-left text-sm"
            onClick={() => {
              toast.dismiss(t.id);
              onOpenRef.current(a.conversationId);
            }}
          >
            <span className="block font-semibold">{a.customerName} paid for {a.bookingReference}</span>
            <span className="block opacity-80">They&apos;ve been handed to you. Say hello.</span>
            <span className="mt-1 block text-xs font-semibold text-gold">Open chat</span>
          </button>
        ),
        { id: `assigned-${a.conversationId}`, duration: 15_000, icon: <Headset size={18} className="text-gold" /> },
      );
    };

    socket.on('connect', onConnect);
    socket.on('chat:handover', onHandover);
    socket.on('chat:assigned', onAssigned);
    socket.on('booking:attention', onBookingAttention);
    socket.on('disconnect', onDisconnect);
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    socket.on('conversation:read', onRead);
    socket.on('presence', onPresence);
    if (socket.connected) store().setConnected(true);

    return () => {
      typingTimers.forEach(clearTimeout);
      socket.off('connect', onConnect);
      socket.off('chat:handover', onHandover);
      socket.off('chat:assigned', onAssigned);
      socket.off('booking:attention', onBookingAttention);
      socket.off('disconnect', onDisconnect);
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
      socket.off('conversation:read', onRead);
      socket.off('presence', onPresence);
    };
  }, [qc, router, userId]);

  // Signed out: close the socket and drop cached chats from memory.
  useEffect(() => {
    if (userId) return;
    stopChatSocket();
    qc.removeQueries({ queryKey: chatKeys.all });
  }, [qc, userId]);

  return <>{children}</>;
}
