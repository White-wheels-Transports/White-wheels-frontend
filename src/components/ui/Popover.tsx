'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

/**
 * Open/close state for a field with a floating panel (dropdowns, calendars):
 * closes on a click outside the field or panel, and on Escape (focus returns
 * to the field).
 */
export function usePopover<T extends HTMLElement = HTMLButtonElement>() {
  const anchorRef = useRef<T>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        anchorRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return { anchorRef, panelRef, open, setOpen, close, toggle: () => setOpen((o) => !o) };
}

const GAP = 6;
const EDGE = 8;

/**
 * The floating panel. Rendered into <body> so cards, tables and modals can't
 * clip it; sits under its field, or above when there is more room there, and
 * follows the field on scroll and resize.
 */
export function PopoverPanel({
  open,
  anchorRef,
  panelRef,
  children,
  matchWidth = false,
  align = 'start',
  className,
  ...aria
}: {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  /** Panel at least as wide as the field (dropdowns). */
  matchWidth?: boolean;
  align?: 'start' | 'end';
  className?: string;
  id?: string;
  role?: string;
  'aria-label'?: string;
}) {
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });

  const place = useCallback(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const width = Math.max(panel.offsetWidth, matchWidth ? anchor.width : 0);
    const below = window.innerHeight - anchor.bottom - GAP - EDGE;
    const above = anchor.top - GAP - EDGE;
    const upward = panel.scrollHeight > below && above > below;
    const left = Math.min(
      Math.max(EDGE, align === 'end' ? anchor.right - width : anchor.left),
      window.innerWidth - width - EDGE,
    );
    setStyle({
      position: 'fixed',
      left,
      minWidth: matchWidth ? anchor.width : undefined,
      maxHeight: Math.max(160, upward ? above : below),
      ...(upward ? { bottom: window.innerHeight - anchor.top + GAP } : { top: anchor.bottom + GAP }),
    });
  }, [anchorRef, panelRef, matchWidth, align]);

  useLayoutEffect(() => {
    if (!open) {
      setStyle({ visibility: 'hidden' });
      return;
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={panelRef}
      style={{ position: 'fixed', top: 0, left: 0, ...style }}
      className={cn('z-[70] overflow-auto rounded-2xl border border-border bg-surface shadow-2xl shadow-black/40', className)}
      {...aria}
    >
      {children}
    </div>,
    document.body,
  );
}
