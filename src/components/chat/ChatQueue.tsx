'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { Clock3, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { chatKeys, claimQueuedChat, getChatQueue, handoverKeys } from '@/lib/api/chat';
import { extractApiError } from '@/lib/api/client';

/**
 * Paid customers who arrived while nobody was online. The first staff member to
 * come online gets them automatically; anyone can take one sooner.
 */
export function ChatQueue({ onTaken }: { onTaken: (conversationId: string) => void }) {
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: handoverKeys.queue, queryFn: getChatQueue, refetchInterval: 30_000 });
  const take = useMutation({
    mutationFn: claimQueuedChat,
    onSuccess: ({ conversationId }) => {
      void qc.invalidateQueries({ queryKey: handoverKeys.queue });
      void qc.invalidateQueries({ queryKey: chatKeys.conversations });
      onTaken(conversationId);
    },
    onError: (error) => {
      toast.error(extractApiError(error));
      void qc.invalidateQueries({ queryKey: handoverKeys.queue });
    },
  });

  const items = queue.data ?? [];
  if (!items.length) return null;

  return (
    <div className="shrink-0 border-b border-border bg-amber-500/5">
      <p className="flex items-center gap-1.5 px-3 pt-3 text-[11px] font-bold uppercase tracking-wide text-amber-300">
        <Clock3 size={12} /> Waiting for a reply ({items.length})
      </p>
      <ul className="max-h-48 overflow-y-auto px-2 pb-2 pt-1">
        {items.map((q) => {
          const late = q.replyBy !== null && new Date(q.replyBy).getTime() < Date.now();
          return (
            <li key={q.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{q.customerName}</p>
                <p className={`truncate text-[11px] ${late ? 'text-red-400' : 'text-gray-500'}`}>
                  {q.bookingReference} · paid {formatDistanceToNowStrict(new Date(q.queuedAt))} ago
                  {late && ' · reply overdue'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => take.mutate(q.id)}
                disabled={take.isPending}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50"
              >
                {take.isPending && take.variables === q.id && <Loader2 size={12} className="animate-spin" />}
                Take
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
