'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CarFront,
  Check,
  CheckCheck,
  CreditCard,
  HandCoins,
  Loader2,
  MessageSquareMore,
  Package,
  PackagePlus,
  Trash2,
  UserRoundPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { extractApiError } from '@/lib/api/client';
import { startChatSocket } from '@/lib/chat/socket';
import { useAuthStore } from '@/store/auth';
import {
  clearReadNotifications,
  deleteNotification,
  listNotifications,
  NOTIFICATION_EVENT,
  notificationKeys,
  readAllNotifications,
  setNotificationRead,
  unreadNotificationCount,
  type AppNotification,
  type NotificationKind,
} from '@/lib/api/notifications';
import { PopoverPanel, usePopover } from '@/components/ui/Popover';
import { Skeleton } from '@/components/ui/Skeleton';

const KIND: Record<NotificationKind, { icon: LucideIcon; tone: string }> = {
  payment_received: { icon: CreditCard, tone: 'text-emerald-300 bg-emerald-500/10' },
  balance_due: { icon: Wallet, tone: 'text-amber-300 bg-amber-500/10' },
  refund_processed: { icon: HandCoins, tone: 'text-emerald-300 bg-emerald-500/10' },
  driver_assigned: { icon: CarFront, tone: 'text-gold bg-gold/10' },
  booking_update: { icon: CalendarClock, tone: 'text-sky-300 bg-sky-500/10' },
  courier_priced: { icon: Package, tone: 'text-gold bg-gold/10' },
  booking_needs_driver: { icon: UserRoundPlus, tone: 'text-gold bg-gold/10' },
  refund_attention: { icon: AlertTriangle, tone: 'text-red-300 bg-red-500/10' },
  chat_waiting: { icon: MessageSquareMore, tone: 'text-sky-300 bg-sky-500/10' },
  courier_request: { icon: PackagePlus, tone: 'text-gold bg-gold/10' },
};

/** Checks the count now and then in case the live connection is down. */
const POLL_MS = 60_000;

/**
 * The bell in the top bar: everything the user may have missed (payments,
 * refunds, drivers, or for staff the work waiting for them). New ones arrive
 * live over the chat socket; reading, re-marking and clearing are per item.
 */
export function NotificationBell({ className }: { className?: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { anchorRef, panelRef, open, toggle, close } = usePopover<HTMLButtonElement>();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const userId = useAuthStore((s) => s.user?.id);

  const count = useQuery({
    queryKey: notificationKeys.unread,
    queryFn: unreadNotificationCount,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    enabled: Boolean(userId),
  });
  const list = useInfiniteQuery({
    queryKey: notificationKeys.list(unreadOnly),
    queryFn: ({ pageParam }) => listNotifications(pageParam, unreadOnly),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled: open && Boolean(userId),
  });

  // Live: a new notification refreshes the badge (and the list if it's open).
  useEffect(() => {
    if (!userId) return;
    const socket = startChatSocket();
    const onNew = () => void qc.invalidateQueries({ queryKey: notificationKeys.all });
    socket.on(NOTIFICATION_EVENT, onNew);
    socket.on('connect', onNew);
    return () => {
      socket.off(NOTIFICATION_EVENT, onNew);
      socket.off('connect', onNew);
    };
  }, [qc, userId]);

  const refresh = () => qc.invalidateQueries({ queryKey: notificationKeys.all });
  const onError = (error: unknown) => toast.error(extractApiError(error));
  const toggleRead = useMutation({
    mutationFn: (n: AppNotification) => setNotificationRead(n.id, !n.read),
    onSuccess: refresh,
    onError,
  });
  const remove = useMutation({ mutationFn: deleteNotification, onSuccess: refresh, onError });
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess: refresh, onError });
  const clearRead = useMutation({ mutationFn: clearReadNotifications, onSuccess: refresh, onError });

  const openOne = (n: AppNotification) => {
    if (!n.read) toggleRead.mutate(n);
    if (n.link) {
      close();
      router.push(n.link);
    }
  };

  const unread = count.data ?? 0;
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-raised text-gray-300 transition-colors hover:border-gold/40 hover:text-white',
          open && 'border-gold/50 text-white',
          className,
        )}
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-black leading-none text-black ring-2 ring-surface">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <PopoverPanel
        open={open}
        anchorRef={anchorRef}
        panelRef={panelRef}
        align="end"
        role="dialog"
        aria-label="Notifications"
        className="flex w-[min(400px,calc(100vw-16px))] flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 pb-3 pt-4">
          <div>
            <h2 className="text-sm font-bold text-white">Notifications</h2>
            <p className="text-xs text-gray-500">{unread ? `${unread} unread` : "You're all caught up"}</p>
          </div>
          <button
            type="button"
            onClick={() => readAll.mutate()}
            disabled={!unread || readAll.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        </div>

        <div className="flex gap-1 px-4 pt-3" role="tablist" aria-label="Show">
          {[
            { value: false, label: 'All' },
            { value: true, label: 'Unread' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={unreadOnly === tab.value}
              onClick={() => setUnreadOnly(tab.value)}
              className={cn(
                'rounded-lg px-3 py-1 text-xs font-semibold transition-colors',
                unreadOnly === tab.value ? 'bg-gold text-black' : 'text-gray-400 hover:bg-surface-raised hover:text-white',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-2 max-h-[min(460px,60vh)] overflow-y-auto px-2 pb-2">
          {list.isPending ? (
            <ul role="status" aria-label="Loading notifications" className="space-y-1">
              {['w-3/5', 'w-1/2', 'w-2/3'].map((width) => (
                <li key={width} className="flex gap-3 rounded-xl p-3">
                  <Skeleton variant="circular" className="mt-0.5 h-9 w-9 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                    <Skeleton variant="text" className={width} />
                    <Skeleton variant="text" className="h-3 w-full" />
                    <Skeleton variant="text" className="h-2.5 w-16" />
                  </div>
                </li>
              ))}
            </ul>
          ) : list.isError ? (
            <p className="m-2 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-200">{extractApiError(list.error)}</p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-raised text-gray-500">
                <Bell size={18} />
              </span>
              <p className="text-sm font-semibold text-white">{unreadOnly ? 'Nothing unread' : 'No notifications yet'}</p>
              <p className="text-xs text-gray-500">Payments, refunds, drivers and other updates show up here.</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((n) => (
                <Item key={n.id} n={n} onOpen={openOne} onToggle={(x) => toggleRead.mutate(x)} onDelete={(x) => remove.mutate(x.id)} />
              ))}
            </ul>
          )}
          {list.hasNextPage && (
            <button
              type="button"
              onClick={() => void list.fetchNextPage()}
              disabled={list.isFetchingNextPage}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-gray-400 hover:bg-surface-raised hover:text-white"
            >
              {list.isFetchingNextPage && <Loader2 size={13} className="animate-spin" />} Show older
            </button>
          )}
        </div>

        {total > 0 && (
          <div className="flex justify-end border-t border-border px-4 py-2.5">
            <button
              type="button"
              onClick={() => clearRead.mutate()}
              disabled={clearRead.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-400 hover:bg-surface-raised hover:text-white disabled:opacity-40"
            >
              <Trash2 size={13} /> Clear read
            </button>
          </div>
        )}
      </PopoverPanel>
    </>
  );
}

function Item({
  n,
  onOpen,
  onToggle,
  onDelete,
}: {
  n: AppNotification;
  onOpen: (n: AppNotification) => void;
  onToggle: (n: AppNotification) => void;
  onDelete: (n: AppNotification) => void;
}) {
  const { icon: Icon, tone } = KIND[n.kind] ?? KIND.booking_update;
  return (
    <li className={cn('group relative flex gap-3 rounded-xl p-3 transition-colors hover:bg-surface-raised', !n.read && 'bg-gold/[0.04]')}>
      <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full', tone)}>
        <Icon size={16} />
      </span>
      <button type="button" onClick={() => onOpen(n)} className="min-w-0 flex-1 text-left">
        <p className={cn('pr-12 text-sm leading-5', n.read ? 'font-medium text-gray-300' : 'font-semibold text-white')}>{n.title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-gray-400">{n.body}</p>
        <p className="mt-1 text-[11px] text-gray-500">{formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}</p>
      </button>
      {!n.read && <span aria-label="Unread" className="absolute right-3 top-4 h-2 w-2 rounded-full bg-gold group-hover:hidden group-focus-within:hidden [@media(hover:none)]:hidden" />}
      <div className="absolute right-2 top-2 hidden gap-0.5 group-focus-within:flex group-hover:flex [@media(hover:none)]:flex">
        <button
          type="button"
          onClick={() => onToggle(n)}
          aria-label={n.read ? 'Mark as unread' : 'Mark as read'}
          title={n.read ? 'Mark as unread' : 'Mark as read'}
          className="rounded-md p-1.5 text-gray-400 hover:bg-surface hover:text-gold"
        >
          {n.read ? <span className="block h-3.5 w-3.5 rounded-full border-2 border-current" /> : <Check size={14} />}
        </button>
        <button
          type="button"
          onClick={() => onDelete(n)}
          aria-label="Delete notification"
          title="Delete"
          className="rounded-md p-1.5 text-gray-400 hover:bg-surface hover:text-red-300"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );
}
