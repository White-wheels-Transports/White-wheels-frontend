'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PopoverPanel, usePopover } from './Popover';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Quieter second line, e.g. a phone number or what a role can do. */
  hint?: string;
  disabled?: boolean;
}

interface SelectProps<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Shown when no option matches `value`. */
  placeholder?: string;
  /** Accessible name when there is no visible label wrapping the field. */
  ariaLabel?: string;
  /** Search box in the list; on by default for long lists. */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  required?: boolean;
  disabled?: boolean;
  /** Icon before the value. */
  icon?: ReactNode;
  /** Extra classes for the field (height, width, radius). */
  className?: string;
}

/**
 * The app's dropdown: same look as the booking form's fields, a floating list
 * with a check on the chosen option, keyboard support, and search for long
 * lists. `required` still blocks form submission like a native select.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder = 'Choose…',
  ariaLabel,
  searchable,
  searchPlaceholder = 'Search',
  emptyText = 'Nothing matches.',
  required = false,
  disabled = false,
  icon,
  className,
}: SelectProps<T>) {
  const id = useId();
  const { anchorRef, panelRef, open, setOpen, close } = usePopover<HTMLButtonElement>();
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [search, setSearch] = useState('');
  const withSearch = searchable ?? options.length > 8;
  const selected = options.find((o) => o.value === value);
  const term = search.trim().toLowerCase();
  const shown = term ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(term)) : options;

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }
    // Focus the search box, or the chosen option, once the list is on screen.
    const frame = requestAnimationFrame(() => {
      if (withSearch) searchRef.current?.focus();
      else optionRefs.current[Math.max(0, shown.findIndex((o) => o.value === value))]?.focus();
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the list opens
  }, [open]);

  const choose = (next: T) => {
    onChange(next);
    close();
    anchorRef.current?.focus();
  };

  const move = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      optionRefs.current[Math.min(index + 1, shown.length - 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (index > 0) optionRefs.current[index - 1]?.focus();
      else if (withSearch) searchRef.current?.focus();
    } else if (event.key === 'Tab') {
      close();
    }
  };

  return (
    <div className="relative min-w-0">
      <button
        ref={anchorRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'flex h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 text-left text-sm text-white transition-colors hover:border-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-gold/50',
          className,
        )}
      >
        {icon && <span className="shrink-0 text-gold">{icon}</span>}
        <span className={cn('min-w-0 flex-1 truncate', selected ? 'text-white' : 'text-gray-500')}>{selected?.label ?? placeholder}</span>
        <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-gray-500 transition-transform', open && 'rotate-180 text-gold')} />
      </button>
      {required && (
        // Lets the browser's own "please fill in this field" check see the value.
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => undefined}
          onFocus={() => anchorRef.current?.focus()}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
        />
      )}

      <PopoverPanel open={open} anchorRef={anchorRef} panelRef={panelRef} matchWidth className="flex min-w-[12rem] max-w-[min(28rem,calc(100vw-1rem))] flex-col p-0">
        {withSearch && (
          <div className="relative border-b border-border p-2">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  optionRefs.current[0]?.focus();
                } else if (event.key === 'Enter' && shown[0] && !shown[0].disabled) {
                  event.preventDefault();
                  choose(shown[0].value);
                }
              }}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-lg border border-border bg-surface-raised pl-8 pr-3 text-sm text-white placeholder:text-gray-500 focus:border-gold/50 focus:outline-none focus:ring-1 focus:ring-gold/40"
            />
          </div>
        )}
        <div id={id} role="listbox" aria-label={ariaLabel} className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {shown.map((option, index) => {
            const active = option.value === value;
            return (
              <button
                key={option.value || '__empty'}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={active}
                disabled={option.disabled}
                onClick={() => choose(option.value)}
                onKeyDown={(event) => move(event, index)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
                  active ? 'bg-gold/10 text-gold' : 'text-gray-300 hover:bg-surface-raised hover:text-white focus-visible:bg-surface-raised focus-visible:text-white',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{option.label}</span>
                  {option.hint && <span className={cn('block truncate text-xs', active ? 'text-gold/70' : 'text-gray-500')}>{option.hint}</span>}
                </span>
                {active && <Check size={15} aria-hidden="true" className="shrink-0" />}
              </button>
            );
          })}
          {shown.length === 0 && <p className="px-3 py-4 text-center text-xs text-gray-500">{emptyText}</p>}
        </div>
      </PopoverPanel>
    </div>
  );
}
