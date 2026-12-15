'use client';

/* eslint-disable @next/next/no-img-element -- signed Cloudinary thumbnails */
import { useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ImageIcon, X } from 'lucide-react';
import { chatKeys, getSharedMedia } from '@/lib/api/chat';
import { Skeleton } from '@/components/ui/Skeleton';
import { Lightbox } from './ImageGrid';

/** Images shared in one chat (slides over the thread on any screen size). */
export function MediaPanel({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const media = useInfiniteQuery({
    queryKey: chatKeys.media(conversationId),
    queryFn: ({ pageParam }) => getSharedMedia(conversationId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    staleTime: 60_000,
  });
  const items = useMemo(() => media.data?.pages.flatMap((p) => p.items) ?? [], [media.data]);

  return (
    <aside className="chat-fade-in absolute inset-0 z-30 flex flex-col bg-surface sm:left-auto sm:w-80 sm:border-l sm:border-border sm:shadow-2xl">
      <header className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
        <p className="text-sm font-semibold text-white">Shared photos</p>
        <button type="button" onClick={onClose} aria-label="Close shared photos" className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-raised hover:text-white">
          <X size={18} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {media.isLoading && (
          <div role="status" aria-label="Loading photos" className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-lg" />)}
          </div>
        )}
        {media.isSuccess && items.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-gray-500">
            <ImageIcon size={28} className="text-gold" />
            No photos shared yet.
          </div>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          {items.map((item, i) => (
            <button
              key={`${item.messageId}-${item.id}`}
              type="button"
              onClick={() => setViewing(i)}
              className="aspect-square overflow-hidden rounded-lg bg-surface-raised"
              aria-label="Open photo"
            >
              <img src={item.thumbUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {media.hasNextPage && (
          <button
            type="button"
            onClick={() => void media.fetchNextPage()}
            disabled={media.isFetchingNextPage}
            className="mt-3 w-full rounded-lg border border-border py-2 text-xs text-gray-400 hover:text-white"
          >
            {media.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        )}
      </div>
      {viewing !== null && <Lightbox images={items} index={viewing} onClose={() => setViewing(null)} />}
    </aside>
  );
}
