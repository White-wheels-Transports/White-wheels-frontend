import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * One look for every table in the app: a rounded card, a tinted header row,
 * even cell padding, a quiet row hover, and an optional footer (pager).
 * Columns stay on one line where it matters (references, money, dates) so
 * rows don't break into a jumble at narrower widths; the card scrolls sideways instead.
 */

type Align = 'left' | 'right' | 'center';
const alignClass: Record<Align, string> = { left: 'text-left', right: 'text-right', center: 'text-center' };

export function TableCard({ children, footer, className }: { children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-border bg-surface', className)}>
      <div className="overflow-x-auto">{children}</div>
      {footer}
    </div>
  );
}

export function Table({ children, minWidth, className }: { children: ReactNode; minWidth?: number; className?: string }) {
  return (
    <table className={cn('w-full border-collapse text-sm', className)} style={minWidth ? { minWidth } : undefined}>
      {children}
    </table>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="bg-surface-raised/60">
      <tr className="border-b border-border">{children}</tr>
    </thead>
  );
}

export function Th({ align = 'left', className, children, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <th
      scope="col"
      className={cn(
        'whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500 first:pl-5 last:pr-5',
        alignClass[align],
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-border/70">{children}</tbody>;
}

export function Tr({ className, children }: { className?: string; children: ReactNode }) {
  return <tr className={cn('transition-colors hover:bg-white/[0.025]', className)}>{children}</tr>;
}

export function Td({ align = 'left', className, children, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <td className={cn('px-4 py-3.5 align-middle first:pl-5 last:pr-5', alignClass[align], className)} {...rest}>
      {children}
    </td>
  );
}

/** The main value of a cell (name, amount, number). */
export function CellMain({ children, className, mono }: { children: ReactNode; className?: string; mono?: boolean }) {
  return <p className={cn('whitespace-nowrap text-white', mono ? 'font-mono text-[13px] font-medium tracking-tight' : 'font-semibold', className)}>{children}</p>;
}

/** The quieter line under it (date, email, method). */
export function CellSub({ children, className, mono, title }: { children: ReactNode; className?: string; mono?: boolean; title?: string }) {
  return (
    <p className={cn('mt-0.5 truncate text-xs text-gray-500', mono && 'font-mono text-[11px]', className)} title={title}>
      {children}
    </p>
  );
}

export function TableMessage({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-5 py-12 text-center text-sm text-gray-500">
        {children}
      </td>
    </tr>
  );
}

export function TableSkeleton({ colSpan, rows = 5 }: { colSpan: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i}>
          <td colSpan={colSpan} className="px-5 py-4">
            <div className="h-9 animate-pulse rounded-lg bg-surface-raised" />
          </td>
        </tr>
      ))}
    </>
  );
}

/** Footer pager: "1–20 of 54" on the left, previous/next on the right. */
export function TablePager({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / limit));
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);
  const button =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-gray-400 transition-colors hover:border-gold/40 hover:text-white disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-gray-500">
      <span>
        <span className="font-semibold text-white">
          {first.toLocaleString()}–{last.toLocaleString()}
        </span>{' '}
        of {total.toLocaleString()}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline">
            Page {page} of {pages}
          </span>
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={button}>
            <ChevronLeft size={15} />
          </button>
          <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={button}>
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
