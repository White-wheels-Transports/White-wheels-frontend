'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useInfiniteQuery } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import { MessageCircle, Search } from 'lucide-react';
import { chatKeys, listConversations } from '@/lib/api/chat';
import { cn, getInitials } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import { useChatStore } from '@/store/chat';
import { ChatQueue } from '@/components/chat/ChatQueue';
import { ChatThread } from '@/components/chat/ChatThread';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function when(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'd MMM');
}

function StaffInbox() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('c');
  const selected = raw && OBJECT_ID.test(raw) ? raw : null;
  const me = useAuthStore((s) => s.user?.id);
  const typing = useChatStore((s) => s.typing);
  const [query, setQuery] = useState('');

  const inbox = useInfiniteQuery({
    queryKey: chatKeys.conversations,
    queryFn: ({ pageParam }) => listConversations(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    staleTime: 30_000,
  });

  const conversations = useMemo(() => {
    const all = inbox.data?.pages.flatMap((p) => p.items) ?? [];
    const q = query.trim().toLowerCase();
    return q ? all.filter((c) => c.counterpart.name.toLowerCase().includes(q)) : all;
  }, [inbox.data, query]);

  const select = (id: string | null) => router.replace(id ? `/admin/chat?c=${id}` : '/admin/chat', { scroll: false });

  return (
    <div className="flex h-[calc(100dvh-68px-2rem)] min-h-[480px] overflow-hidden rounded-2xl border border-border bg-surface sm:h-[calc(100dvh-68px-3rem)] lg:h-[calc(100dvh-76px-4rem)]">
      <aside className={cn('flex w-full min-w-0 flex-col border-r border-border md:w-[340px] md:shrink-0', selected && 'hidden md:flex')}>
        <div className="shrink-0 space-y-2 border-b border-border p-3">
          <p className="text-sm font-semibold text-white">Customer chats</p>
          <label className="relative block">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customers"
              aria-label="Search customers"
              className="h-9 w-full rounded-lg border border-border bg-surface-raised pl-8 pr-3 text-sm text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none"
            />
          </label>
        </div>
        <ChatQueue onTaken={(id) => select(id)} />
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {inbox.isLoading && <li className="p-6 text-center text-sm text-gray-500">Loading chats…</li>}
          {inbox.isSuccess && conversations.length === 0 && (
            <li className="p-8 text-center text-sm text-gray-500">
              You have no open chats. Customers can message you while you&apos;re online.
            </li>
          )}
          {conversations.map((c) => {
            const isTyping = typing[c.id];
            const mineLast = c.lastMessage?.senderId === me;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => select(c.id)}
                  className={cn(
                    'flex w-full items-center gap-3 border-b border-border/60 px-3 py-3 text-left transition-colors hover:bg-surface-raised',
                    selected === c.id && 'bg-gold/10',
                  )}
                >
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-xs font-bold text-gold">
                    {getInitials(c.counterpart.name)}
                    {c.counterpart.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-emerald-400" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-white">{c.counterpart.name}</span>
                      {c.lastMessage && (
                        <span className={cn('shrink-0 text-[11px]', c.unread ? 'text-gold' : 'text-gray-500')}>{when(c.lastMessage.at)}</span>
                      )}
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn('truncate text-xs', isTyping ? 'text-gold' : 'text-gray-500')}>
                        {isTyping ? 'typing…' : `${mineLast ? 'You: ' : ''}${c.lastMessage?.preview ?? ''}`}
                      </span>
                      {c.unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gold px-1.5 text-[11px] font-bold text-black">
                          {c.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {inbox.hasNextPage && (
            <li className="p-3">
              <button
                type="button"
                onClick={() => void inbox.fetchNextPage()}
                disabled={inbox.isFetchingNextPage}
                className="w-full rounded-lg border border-border py-2 text-xs text-gray-400 hover:text-white"
              >
                {inbox.isFetchingNextPage ? 'Loading…' : 'Load older chats'}
              </button>
            </li>
          )}
        </ul>
      </aside>

      <section className={cn('min-w-0 flex-1', !selected && 'hidden md:block')}>
        {selected ? (
          <ChatThread key={selected} conversationId={selected} audience="staff" onBack={() => select(null)} />
        ) : (
          <div className="chat-wall flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <MessageCircle size={36} className="text-gold" />
            <p className="text-sm font-semibold text-white">Select a chat</p>
            <p className="max-w-xs text-xs text-gray-500">
              Customers see you by name only. When you&apos;re online, new customers can start a chat with you.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminChatPage() {
  return (
    <Suspense fallback={null}>
      <StaffInbox />
    </Suspense>
  );
}
