'use client';

import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock3, Headset, MessageCircle } from 'lucide-react';
import { getBookingChat, handoverKeys } from '@/lib/api/chat';
import { useChatStore } from '@/store/chat';

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * After a payment the customer is handed to a staff member in chat. Shows who,
 * or when to expect a reply if nobody was online. With `autoOpen` (we arrive
 * here straight from checkout) the chat opens as soon as it's ready.
 */
export function BookingChatCard({ bookingId, autoOpen = false, courier = false }: { bookingId: string; autoOpen?: boolean; courier?: boolean }) {
  const openWidget = useChatStore((s) => s.openWidget);
  const chat = useQuery({
    queryKey: handoverKeys.booking(bookingId),
    queryFn: () => getBookingChat(bookingId),
    // The handover runs a moment after the payment: check until it lands.
    refetchInterval: (q) => (q.state.data?.status === 'assigned' ? false : autoOpen ? 3000 : 30_000),
  });
  const opened = useRef(false);
  const data = chat.data;

  useEffect(() => {
    if (!autoOpen || opened.current || !data?.conversationId) return;
    opened.current = true;
    openWidget({ conversationId: data.conversationId, bookingId });
  }, [autoOpen, data?.conversationId, bookingId, openWidget]);

  if (!data || data.status === 'none') return null;

  const open = () =>
    data.conversationId ? openWidget({ conversationId: data.conversationId, bookingId }) : openWidget({ bookingId });

  return (
    <article className="rounded-2xl border border-gold/30 bg-gold/5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-gold">
          {data.status === 'assigned' ? <Headset size={18} /> : <Clock3 size={18} />}
        </span>
        <div className="min-w-0">
          {data.status === 'assigned' ? (
            <>
              <p className="font-bold text-white">{data.staff?.name ?? 'Our team'} is looking after your {courier ? 'parcel' : 'trip'}</p>
              <p className="mt-1 text-xs leading-5 text-gray-400">
                {courier ? 'Ask about the pickup, the delivery or anything else.' : 'Ask about pickup, your driver or anything else.'} Your receipt is one tap away in the chat.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold text-white">Our team will reply soon</p>
              <p className="mt-1 text-xs leading-5 text-gray-400">
                Nobody was online when you paid.
                {data.replyBy && <> Expect a reply by <span className="font-semibold text-gray-200">{when(data.replyBy)}</span>.</>}{' '}
                We&apos;ll open the chat for you the moment someone picks it up.
              </p>
            </>
          )}
        </div>
      </div>
      {data.status === 'assigned' && (
        <button
          type="button"
          onClick={open}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-bold text-black transition-opacity hover:opacity-90"
        >
          <MessageCircle size={16} /> Open chat
        </button>
      )}
    </article>
  );
}
