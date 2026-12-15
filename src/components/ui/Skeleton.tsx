import { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular';
}

export function Skeleton({
  variant = 'rectangular',
  className,
  ...props
}: SkeletonProps) {
  const variantStyles = {
    text: 'h-4 w-full rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-xl',
  };

  return (
    <div
      className={cn(
        'animate-pulse bg-surface-raised border border-border/50',
        variantStyles[variant],
        className
      )}
      {...props}
    />
  );
}

const LINE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3'];

/**
 * Placeholder rows for icon + text lists (bookings and similar): an icon tile,
 * a title, a quieter line (and an optional meta line), then a status pill and
 * an amount on the right, with the same padding and dividers as the real rows.
 */
export function ListSkeleton({
  rows = 3,
  meta = false,
  label = 'Loading',
  className,
}: {
  rows?: number;
  /** A third line of small details (date, passengers…), as on the bookings page. */
  meta?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <div role="status" aria-label={label} className={cn('divide-y divide-border', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'flex flex-col gap-3 px-5 sm:flex-row sm:items-center sm:justify-between sm:px-6',
            meta ? 'py-5' : 'py-4',
          )}
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className={cn('shrink-0 animate-pulse rounded-xl bg-surface-raised', meta ? 'h-11 w-11' : 'h-10 w-10')} />
            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <div className={cn('h-3.5 animate-pulse rounded bg-surface-raised', LINE_WIDTHS[i % LINE_WIDTHS.length])} />
              <div className="h-2.5 w-40 max-w-[60%] animate-pulse rounded bg-surface-raised/70" />
              {meta && (
                <div className="flex gap-4 pt-1">
                  <div className="h-2.5 w-24 animate-pulse rounded bg-surface-raised/70" />
                  <div className="h-2.5 w-20 animate-pulse rounded bg-surface-raised/70" />
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 pl-[52px] sm:pl-0">
            <div className="h-6 w-20 animate-pulse rounded-full bg-surface-raised" />
            <div className="h-3.5 w-16 animate-pulse rounded bg-surface-raised" />
            <div className="h-4 w-4 animate-pulse rounded bg-surface-raised/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * A card placeholder: an icon tile with a title and subtitle, then `rows`
 * label/value lines, in the same rounded card as the app's detail cards.
 */
export function CardSkeleton({ rows = 3, icon = true, className }: { rows?: number; icon?: boolean; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('rounded-2xl border border-border bg-surface p-5 sm:p-6', className)}>
      <div className="flex items-center gap-3">
        {icon && <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-surface-raised" />}
        <div className="flex-1 space-y-2">
          <div className="h-4 w-40 animate-pulse rounded bg-surface-raised" />
          <div className="h-2.5 w-56 max-w-full animate-pulse rounded bg-surface-raised/70" />
        </div>
      </div>
      <div className="mt-5 space-y-3.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className={cn('h-3 animate-pulse rounded bg-surface-raised', LINE_WIDTHS[i % LINE_WIDTHS.length])} />
            <div className="h-3 w-16 animate-pulse rounded bg-surface-raised/70" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Compact two-line rows with a value on the right (a pill or an amount), for
 * the short lists inside cards: payments, balances due, upcoming trips.
 */
export function RowsSkeleton({
  rows = 3,
  trailing = 'text',
  className,
}: {
  rows?: number;
  trailing?: 'text' | 'pill';
  className?: string;
}) {
  return (
    <ul aria-hidden="true" className={cn('divide-y divide-border', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className={cn('h-3.5 animate-pulse rounded bg-surface-raised', LINE_WIDTHS[i % LINE_WIDTHS.length])} />
            <div className="h-2.5 w-32 max-w-[60%] animate-pulse rounded bg-surface-raised/70" />
          </div>
          <div className={cn('shrink-0 animate-pulse bg-surface-raised', trailing === 'pill' ? 'h-6 w-20 rounded-full' : 'h-3.5 w-16 rounded')} />
        </li>
      ))}
    </ul>
  );
}
