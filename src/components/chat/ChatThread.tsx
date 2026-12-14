'use client';

/* eslint-disable @next/next/no-img-element -- local previews (blob: URLs) */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import { ArrowDown, ArrowLeft, ImageIcon, ImagePlus, Reply, SendHorizontal, WifiOff, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  CHAT_IMAGE_MAX_BYTES,
  CHAT_IMAGE_TYPES,
  CHAT_MAX_IMAGES,
  chatKeys,
  getConversation,
  getHistory,
  uploadChatImage,
} from '@/lib/api/chat';
import { extractApiError } from '@/lib/api/client';
import { patchMessage, setReadMarks, upsertMessage } from '@/lib/chat/cache';
import { emitWithAck, getChatSocket } from '@/lib/chat/socket';
import type { ChatAttachment, ChatMessage } from '@/lib/chat/types';
import { cn, getInitials } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import { useChatStore } from '@/store/chat';
import { MediaPanel } from './MediaPanel';
import { MessageBubble } from './MessageBubble';

const MAX_LENGTH = 2000;
const QUOTE_MAX = 300;
/** Send "typing" at most this often while keys are pressed… */
const TYPING_THROTTLE_MS = 3000;
/** …and "stopped" after this much silence. */
const TYPING_IDLE_MS = 4000;
const NEAR_BOTTOM_PX = 140;

function dayLabel(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'd MMMM yyyy');
}

export function lastSeenLabel(online: boolean, lastSeenAt: string | null) {
  if (online) return 'online';
  if (!lastSeenAt) return 'offline';
  const d = new Date(lastSeenAt);
  if (isToday(d)) return `last seen today at ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `last seen yesterday at ${format(d, 'HH:mm')}`;
  return `last seen ${format(d, 'd MMM')} at ${format(d, 'HH:mm')}`;
}

interface PendingImage {
  key: string;
  file: File;
  localUrl: string;
  width: number;
  height: number;
}

/** Reads the image size locally so the bubble reserves the right space at once. */
async function toPending(file: File): Promise<PendingImage> {
  const localUrl = URL.createObjectURL(file);
  const size = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1, height: 1 });
    img.src = localUrl;
  });
  return { key: crypto.randomUUID(), file, localUrl, ...size };
}

interface Props {
  conversationId: string;
  onBack?: () => void;
  onClose?: () => void;
  /** Customer view: explain offline staff. */
  audience: 'customer' | 'staff';
  /** Shown under the header (e.g. the booking's receipt bar). */
  banner?: ReactNode;
}

export function ChatThread({ conversationId, onBack, onClose, audience, banner }: Props) {
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const connected = useChatStore((s) => s.connected);
  const typing = useChatStore((s) => s.typing[conversationId]);
  const setActive = useChatStore((s) => s.setActive);
  const [showMedia, setShowMedia] = useState(false);

  const conversation = useQuery({
    queryKey: chatKeys.conversation(conversationId),
    queryFn: () => getConversation(conversationId),
    staleTime: 30_000,
  });
  const history = useInfiniteQuery({
    queryKey: chatKeys.history(conversationId),
    queryFn: ({ pageParam }) => getHistory(conversationId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => {
      const oldest = last.items.filter((m) => !m.status).at(-1);
      return last.hasMore && oldest ? oldest.id : undefined;
    },
    staleTime: Infinity, // kept current by socket events
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = history;

  // Oldest -> newest for rendering.
  const messages = useMemo(
    () => (history.data?.pages.flatMap((p) => p.items) ?? []).slice().reverse(),
    [history.data],
  );
  const counterpart = conversation.data?.counterpart;
  const readByThemAt = conversation.data?.readByCounterpartAt ?? null;

  // Only messages that arrive live animate in; history (first load, older pages) appears instantly.
  const historic = useRef<Set<string> | null>(null);
  if (historic.current === null && history.isSuccess) {
    historic.current = new Set(messages.map((m) => m.id));
  }
  const olderIds = useMemo(
    () => new Set(history.data?.pages.slice(1).flatMap((p) => p.items.map((m) => m.id)) ?? []),
    [history.data],
  );

  // ------------------------------------------------------------ active + read
  useEffect(() => {
    setActive(conversationId);
    return () => {
      if (useChatStore.getState().activeConversationId === conversationId) setActive(null);
    };
  }, [conversationId, setActive]);

  const newest = messages.at(-1);
  const newestIncomingId = newest && newest.senderId !== me?.id && !newest.status ? newest.id : null;
  useEffect(() => {
    if (!newestIncomingId) return;
    const markRead = () => {
      if (document.visibilityState !== 'visible') return;
      setReadMarks(qc, conversationId, 'mine', new Date().toISOString());
      void emitWithAck('conversation:read', { conversationId }).then(() =>
        qc.invalidateQueries({ queryKey: chatKeys.unread }),
      );
    };
    const timer = setTimeout(markRead, 300);
    document.addEventListener('visibilitychange', markRead);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', markRead);
    };
  }, [newestIncomingId, conversationId, qc]);

  // ------------------------------------------------------------ scrolling
  const scroller = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const initialScrolled = useRef(false);
  const [showJump, setShowJump] = useState(false);
  const [unseen, setUnseen] = useState(0);

  const nearBottom = () => {
    const el = scroller.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };
  const scrollToBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setUnseen(0);
  }, []);

  // Load older pages when the top comes into view; keep the reading position.
  useEffect(() => {
    const el = topSentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasNextPage && !isFetchingNextPage && scroller.current) {
          prepend.current = { height: scroller.current.scrollHeight, top: scroller.current.scrollTop };
          void fetchNextPage();
        }
      },
      { root: scroller.current, rootMargin: '400px 0px 0px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const pageCount = history.data?.pages.length ?? 0;
  const hasMessages = messages.length > 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !hasMessages) return;
    if (!initialScrolled.current) {
      initialScrolled.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (prepend.current) {
      const { height, top } = prepend.current;
      prepend.current = null;
      el.scrollTop = el.scrollHeight - height + top;
    }
  }, [pageCount, hasMessages]);

  const lastKey = newest ? (newest.clientId ?? newest.id) : undefined;
  const lastMine = newest?.senderId === me?.id;
  useLayoutEffect(() => {
    if (!initialScrolled.current || !lastKey) return;
    if (lastMine || nearBottom()) scrollToBottom(true);
    else setUnseen((n) => n + 1);
  }, [lastKey, lastMine, scrollToBottom]);

  useEffect(() => {
    if (typing && nearBottom()) scrollToBottom(true);
  }, [typing, scrollToBottom]);

  // Jump to a replied-to message, loading a few older pages if needed.
  const jumpTo = useCallback(
    async (messageId: string) => {
      for (let i = 0; i < 6; i++) {
        const target = scroller.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`);
        if (target) {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          target.classList.remove('chat-flash');
          void target.offsetWidth;
          target.classList.add('chat-flash');
          return;
        }
        const state = qc.getQueryState(chatKeys.history(conversationId));
        if (!hasNextPage || state?.fetchStatus === 'fetching') break;
        if (scroller.current) prepend.current = { height: scroller.current.scrollHeight, top: scroller.current.scrollTop };
        await fetchNextPage();
        await new Promise((r) => requestAnimationFrame(r));
      }
      toast('That message is further back in the chat.');
    },
    [conversationId, fetchNextPage, hasNextPage, qc],
  );

  // ------------------------------------------------------------ replying
  const [reply, setReply] = useState<{ message: ChatMessage; quote: string } | null>(null);
  const [selection, setSelection] = useState<{ message: ChatMessage; quote: string; x: number; y: number } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  const startReply = useCallback((message: ChatMessage, quote?: string) => {
    if (message.status) return;
    const fallback = message.body || (message.attachments.length > 1 ? `📷 ${message.attachments.length} photos` : '📷 Photo');
    setReply({ message, quote: (quote ?? fallback).slice(0, QUOTE_MAX) });
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    input.current?.focus();
  }, []);

  // Highlight part of a message -> "Reply" chip next to the selection.
  useEffect(() => {
    const onSelectionEnd = () => {
      const sel = window.getSelection();
      const root = scroller.current;
      if (!sel || sel.isCollapsed || !root || sel.rangeCount === 0) return setSelection(null);
      const anchor = sel.anchorNode?.parentElement?.closest<HTMLElement>('[data-body]');
      const focus = sel.focusNode?.parentElement?.closest<HTMLElement>('[data-body]');
      if (!anchor || anchor !== focus || !root.contains(anchor)) return setSelection(null);
      const id = anchor.closest<HTMLElement>('[data-message-id]')?.dataset.messageId;
      const message = id ? byId.get(id) : undefined;
      const quote = sel.toString().trim();
      if (!message || !quote || !message.body.includes(quote)) return setSelection(null);
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const box = root.getBoundingClientRect();
      setSelection({
        message,
        quote: quote.slice(0, QUOTE_MAX),
        x: Math.min(Math.max(rect.left + rect.width / 2 - box.left, 70), box.width - 70),
        y: rect.top - box.top + root.scrollTop - 40,
      });
    };
    const el = scroller.current;
    el?.addEventListener('mouseup', onSelectionEnd);
    el?.addEventListener('touchend', onSelectionEnd);
    el?.addEventListener('keyup', onSelectionEnd);
    return () => {
      el?.removeEventListener('mouseup', onSelectionEnd);
      el?.removeEventListener('touchend', onSelectionEnd);
      el?.removeEventListener('keyup', onSelectionEnd);
    };
  }, [byId]);

  // ------------------------------------------------------------ composing
  const [draft, setDraft] = useState('');
  const [images, setImages] = useState<PendingImage[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastTypingSent = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Files behind each optimistic message, so a failed send can be retried. */
  const outbox = useRef(new Map<string, PendingImage[]>());

  useEffect(() => {
    const box = outbox.current;
    return () => box.forEach((list) => list.forEach((p) => URL.revokeObjectURL(p.localUrl)));
  }, []);

  const sendTyping = useCallback(
    (state: boolean) => {
      // Fire-and-forget, no ack: typing must never wait on the network.
      getChatSocket()?.volatile.emit('typing', { conversationId, typing: state });
      lastTypingSent.current = state ? Date.now() : 0;
    },
    [conversationId],
  );
  useEffect(
    () => () => {
      clearTimeout(idleTimer.current);
      if (lastTypingSent.current) sendTyping(false);
    },
    [sendTyping],
  );

  const onDraftChange = (value: string) => {
    setDraft(value);
    const el = input.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }
    clearTimeout(idleTimer.current);
    if (!value.trim()) {
      if (lastTypingSent.current) sendTyping(false);
      return;
    }
    if (Date.now() - lastTypingSent.current > TYPING_THROTTLE_MS) sendTyping(true);
    idleTimer.current = setTimeout(() => sendTyping(false), TYPING_IDLE_MS);
  };

  const addFiles = async (files: File[]) => {
    const room = CHAT_MAX_IMAGES - images.length;
    if (room <= 0) return toast.error(`Up to ${CHAT_MAX_IMAGES} photos per message`);
    const accepted: File[] = [];
    for (const file of files) {
      if (!CHAT_IMAGE_TYPES.includes(file.type)) toast.error(`${file.name}: only JPG, PNG or WebP photos`);
      else if (file.size > CHAT_IMAGE_MAX_BYTES) toast.error(`${file.name} is over 8 MB`);
      else accepted.push(file);
    }
    if (accepted.length > room) toast.error(`Up to ${CHAT_MAX_IMAGES} photos per message`);
    const next = await Promise.all(accepted.slice(0, room).map(toPending));
    setImages((current) => [...current, ...next].slice(0, CHAT_MAX_IMAGES));
    input.current?.focus();
  };

  const removeImage = (key: string) =>
    setImages((current) => {
      const gone = current.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.localUrl);
      return current.filter((p) => p.key !== key);
    });

  const deliver = useCallback(
    async (message: ChatMessage) => {
      const clientId = message.clientId!;
      try {
        // Upload any images not uploaded yet (in parallel), showing progress on the bubble.
        const files = outbox.current.get(clientId) ?? [];
        const uploaded: ChatAttachment[] = await Promise.all(
          message.attachments.map(async (att, i) => {
            if (!att.id.startsWith('local-')) return att;
            const file = files[i]?.file;
            if (!file) throw new Error('missing file');
            const result = await uploadChatImage(conversationId, file, (fraction) =>
              patchMessage(qc, conversationId, clientId, {
                attachments: (
                  qc.getQueryData<{ pages: { items: ChatMessage[] }[] }>(chatKeys.history(conversationId))
                    ?.pages.flatMap((p) => p.items)
                    .find((m) => m.clientId === clientId)?.attachments ?? message.attachments
                ).map((a, j) => (j === i ? { ...a, progress: Math.min(fraction, 0.99) } : a)),
              }),
            );
            return { ...result, localUrl: att.localUrl };
          }),
        );
        patchMessage(qc, conversationId, clientId, { attachments: uploaded });
        const ack = await emitWithAck<ChatMessage>('message:send', {
          conversationId,
          ...(message.body ? { body: message.body } : {}),
          ...(uploaded.length ? { attachments: uploaded.map((a) => a.id) } : {}),
          clientId,
          ...(message.replyTo ? { replyTo: { messageId: message.replyTo.messageId, quote: message.replyTo.quote } } : {}),
        });
        if (!ack.success) throw new Error(ack.message);
        // Keep the local preview until the signed image has loaded: no flicker.
        upsertMessage(qc, {
          ...ack.data,
          attachments: ack.data.attachments.map((a, i) => ({ ...a, localUrl: uploaded[i]?.localUrl })),
        });
        outbox.current.delete(clientId);
      } catch (error) {
        patchMessage(qc, conversationId, clientId, { status: 'failed' });
        toast.error(error instanceof Error && !('isAxiosError' in error) ? error.message : extractApiError(error));
      }
    },
    [conversationId, qc],
  );

  const send = () => {
    const body = draft.trim();
    if ((!body && images.length === 0) || !me) return;
    const clientId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: `tmp-${clientId}`,
      clientId,
      conversationId,
      senderId: me.id,
      body: body.slice(0, MAX_LENGTH),
      attachments: images.map((p) => ({
        id: `local-${p.key}`,
        url: '',
        thumbUrl: '',
        localUrl: p.localUrl,
        width: p.width,
        height: p.height,
        progress: 0,
      })),
      replyTo: reply ? { messageId: reply.message.id, senderId: reply.message.senderId, quote: reply.quote } : null,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    outbox.current.set(clientId, images);
    upsertMessage(qc, optimistic);
    setDraft('');
    setImages([]);
    setReply(null);
    clearTimeout(idleTimer.current);
    if (lastTypingSent.current) sendTyping(false);
    if (input.current) input.current.style.height = 'auto';
    void deliver(optimistic);
  };

  const retry = useCallback(
    (message: ChatMessage) => {
      patchMessage(qc, conversationId, message.clientId!, { status: 'sending' });
      void deliver({ ...message, status: 'sending' });
    },
    [conversationId, deliver, qc],
  );

  const replyAuthor = useCallback(
    (senderId: string) => (senderId === me?.id ? 'You' : (counterpart?.name ?? 'Them')),
    [counterpart?.name, me?.id],
  );

  // ------------------------------------------------------------ render
  const status = typing ? 'typing…' : counterpart ? lastSeenLabel(counterpart.online, counterpart.lastSeenAt) : '';
  const canSend = draft.trim().length > 0 || images.length > 0;

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 py-2.5">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back to chats" className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white">
            <ArrowLeft size={18} />
          </button>
        )}
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-xs font-bold text-gold">
          {counterpart ? getInitials(counterpart.name) : '…'}
          {counterpart?.online && <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-400" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{counterpart?.name ?? 'Loading…'}</p>
          <p className={cn('truncate text-xs transition-colors', typing ? 'text-emerald-400' : 'text-gray-500')}>{status}</p>
        </div>
        {!connected && (
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-400/10 px-2 py-1 text-[11px] text-orange-300" title="Reconnecting">
            <WifiOff size={12} /> <span className="hidden sm:inline">Reconnecting</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => setShowMedia(true)}
          aria-label="Shared photos"
          title="Shared photos"
          className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white"
        >
          <ImageIcon size={18} />
        </button>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close chat" className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white">
            <X size={18} />
          </button>
        )}
      </header>
      {banner}

      {audience === 'customer' && counterpart && !counterpart.online && (
        <p className="shrink-0 border-b border-border bg-surface-raised/60 px-4 py-2 text-xs text-gray-400">
          {counterpart.name} is away right now. You can keep writing; they&apos;ll reply when they&apos;re back.
        </p>
      )}

      <div ref={scroller} className="chat-wall relative min-h-0 flex-1 overflow-y-auto overscroll-contain py-2" onScroll={() => setShowJump(!nearBottom())}>
        <div ref={topSentinel} className="h-px" />
        {isFetchingNextPage && <p className="py-2 text-center text-xs text-gray-500">Loading earlier messages…</p>}
        {!hasNextPage && hasMessages && (
          <p className="mx-auto my-3 w-fit max-w-[90%] rounded-lg bg-surface/80 px-3 py-1.5 text-center text-[11px] text-gray-500">
            Messages are private between you and {counterpart?.name ?? 'this person'}.
          </p>
        )}
        {history.isLoading && <p className="py-10 text-center text-sm text-gray-500">Loading messages…</p>}
        {history.isSuccess && !hasMessages && <p className="py-10 text-center text-sm text-gray-500">Say hello 👋</p>}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
          const tail = newDay || !prev || prev.senderId !== m.senderId;
          const animate = historic.current !== null && !historic.current.has(m.id) && !olderIds.has(m.id);
          return (
            <div key={m.clientId ?? m.id}>
              {newDay && (
                <p className="sticky top-1 z-10 mx-auto my-2 w-fit rounded-lg bg-surface/90 px-3 py-1 text-[11px] font-medium text-gray-400 shadow-sm">
                  {dayLabel(m.createdAt)}
                </p>
              )}
              <MessageBubble
                message={m}
                mine={m.senderId === me?.id}
                tail={tail}
                animate={animate}
                readByThemAt={readByThemAt}
                replyAuthor={replyAuthor}
                onReply={startReply}
                onJumpTo={jumpTo}
                onRetry={retry}
              />
            </div>
          );
        })}

        {typing && (
          <div className="chat-enter chat-enter-in mt-2 flex px-3 sm:px-[6%]" aria-live="polite">
            <div className="chat-bubble chat-bubble-in chat-tail px-3 py-2.5 text-gray-400">
              <span className="sr-only">{typing.name} is typing</span>
              <span className="chat-typing-dots" aria-hidden="true"><span /><span /><span /></span>
            </div>
          </div>
        )}

        {selection && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => startReply(selection.message, selection.quote)}
            style={{ left: selection.x, top: Math.max(selection.y, 4) }}
            className="chat-pop absolute z-20 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-black shadow-lg"
          >
            <Reply size={13} /> Reply to this part
          </button>
        )}
      </div>

      {(showJump || unseen > 0) && (
        <div className="relative">
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            aria-label="Scroll to latest messages"
            className="chat-pop absolute -top-12 right-4 z-20 flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3 text-xs text-gray-300 shadow-lg hover:text-white"
          >
            {unseen > 0 && <span className="font-semibold text-gold">{unseen} new</span>}
            <ArrowDown size={15} />
          </button>
        </div>
      )}

      <footer className="shrink-0 border-t border-border bg-surface px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {reply && (
          <div className="chat-fade-in mb-2 flex items-start gap-2 rounded-lg border-l-4 border-gold bg-surface-raised px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-gold">Replying to {replyAuthor(reply.message.senderId)}</p>
              <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs text-gray-400">{reply.quote}</p>
            </div>
            <button type="button" onClick={() => setReply(null)} aria-label="Cancel reply" className="rounded p-1 text-gray-500 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}
        {images.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {images.map((p) => (
              <div key={p.key} className="chat-pop relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border">
                <img src={p.localUrl} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(p.key)}
                  aria-label="Remove photo"
                  className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            ref={fileInput}
            type="file"
            accept={CHAT_IMAGE_TYPES.join(',')}
            multiple
            hidden
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            aria-label="Attach photos"
            title="Attach photos (JPG, PNG, WebP)"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-border text-gray-400 transition-colors hover:border-gold/50 hover:text-gold"
          >
            <ImagePlus size={18} />
          </button>
          <textarea
            ref={input}
            rows={1}
            value={draft}
            maxLength={MAX_LENGTH}
            onChange={(e) => onDraftChange(e.target.value)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'));
              if (files.length) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            onBlur={() => lastTypingSent.current && sendTyping(false)}
            placeholder={images.length ? 'Add a caption' : 'Type a message'}
            aria-label="Message"
            enterKeyHint="send"
            className="max-h-[140px] min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl border border-border bg-surface-raised px-4 py-2.5 text-[16px] text-white placeholder:text-gray-500 focus:border-gold/60 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-gold text-black transition-[opacity,transform] duration-150 active:scale-90 disabled:opacity-40"
          >
            <SendHorizontal size={18} />
          </button>
        </form>
        {draft.length > MAX_LENGTH - 200 && (
          <p className="mt-1 text-right text-[11px] text-gray-500">{draft.length}/{MAX_LENGTH}</p>
        )}
      </footer>

      {showMedia && <MediaPanel conversationId={conversationId} onClose={() => setShowMedia(false)} />}
    </div>
  );
}
