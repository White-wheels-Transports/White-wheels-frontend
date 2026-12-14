'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, X } from 'lucide-react';
import { chatKeys, getUnread } from '@/lib/api/chat';
import { useChatStore } from '@/store/chat';
import { BookingReceiptBar } from './BookingReceiptBar';
import { ChatThread } from './ChatThread';
import { StaffPicker } from './StaffPicker';

/** Customer chat: a floating button that opens the team list, then a thread. */
export function ChatWidget() {
  const { widgetOpen, activeConversationId, bookingId, openWidget, closeWidget } = useChatStore();
  const unread = useQuery({ queryKey: chatKeys.unread, queryFn: getUnread, staleTime: 30_000 });
  const count = unread.data?.unread ?? 0;

  useEffect(() => {
    if (!widgetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeWidget();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [widgetOpen, closeWidget]);

  return (
    <>
      {widgetOpen && (
        <section
          role="dialog"
          aria-label="Chat with our team"
          className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-surface sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[400px] sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl"
        >
          {activeConversationId ? (
            <div className="min-h-0 flex-1">
              <ChatThread
                banner={bookingId ? <BookingReceiptBar bookingId={bookingId} /> : undefined} conversationId={activeConversationId} audience="customer" onBack={() => useChatStore.setState({ activeConversationId: null, bookingId: null })} onClose={closeWidget} />
            </div>
          ) : (
            <>
              <header className="flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-white">Chat with our team</p>
                  <p className="text-xs text-gray-500">We usually reply within a few minutes</p>
                </div>
                <button type="button" onClick={closeWidget} aria-label="Close chat" className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white">
                  <X size={18} />
                </button>
              </header>
              <div className="min-h-0 flex-1">
                <StaffPicker onOpen={(id) => useChatStore.setState({ activeConversationId: id, bookingId: null })} />
              </div>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => (widgetOpen ? closeWidget() : openWidget())}
        aria-label={widgetOpen ? 'Close chat' : count ? `Open chat, ${count} unread` : 'Open chat'}
        className={`fixed bottom-5 right-5 z-[61] h-14 w-14 items-center justify-center rounded-full bg-gold text-black shadow-xl transition-transform hover:scale-105 sm:bottom-6 sm:right-6 ${widgetOpen ? 'hidden sm:flex' : 'flex'}`}
      >
        {widgetOpen ? <X size={22} /> : <MessageCircle size={24} />}
        {!widgetOpen && count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
    </>
  );
}
