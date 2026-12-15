'use client';

import { useEffect, useId, useState } from 'react';
import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { DayPicker, type DateRange } from 'react-day-picker';
import { cn } from '@/lib/utils';
import { calendarClass, calendarStyle, dateFromKey, dateKey, longDate, shortDate, startOfMonth } from './calendar';
import { PopoverPanel, usePopover } from './Popover';

const fieldClass =
  'flex h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-left text-sm text-white transition-colors hover:border-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold';

/** Clear / Today row under a calendar. */
export function CalendarFooter({
  canClear,
  onClear,
  onToday,
  todayDisabled = false,
  todayLabel = 'Today',
}: {
  canClear: boolean;
  onClear: () => void;
  onToday?: () => void;
  todayDisabled?: boolean;
  todayLabel?: string;
}) {
  return (
    <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
      <button
        type="button"
        onClick={onClear}
        disabled={!canClear}
        className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-400 hover:bg-surface-raised hover:text-white disabled:opacity-40"
      >
        Clear
      </button>
      {onToday && (
        <button type="button" onClick={onToday} disabled={todayDisabled} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-40">
          {todayLabel}
        </button>
      )}
    </div>
  );
}

/** One day, as "2026-12-15" (holidays and other date lists). */
export function DatePicker({
  value,
  onChange,
  placeholder = 'Choose a date',
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const id = useId();
  const { anchorRef, panelRef, open, setOpen, close } = usePopover<HTMLButtonElement>();
  const selected = dateFromKey(value);
  const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()));
  useEffect(() => {
    if (selected) setMonth(startOfMonth(selected));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the value only
  }, [value]);

  const pick = (date: Date) => {
    onChange(dateKey(date));
    close();
  };

  return (
    <>
      <button ref={anchorRef} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={cn(fieldClass, open && 'border-gold/50', className)}>
        <CalendarDays size={16} className="shrink-0 text-gold" aria-hidden="true" />
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-gray-500')}>{selected ? longDate(selected) : placeholder}</span>
        <ChevronDown size={15} className={cn('shrink-0 text-gray-500 transition-transform', open && 'rotate-180 text-gold')} aria-hidden="true" />
      </button>
      <PopoverPanel open={open} anchorRef={anchorRef} panelRef={panelRef} id={id} role="dialog" aria-label={ariaLabel ?? placeholder} className="w-80 max-w-[calc(100vw-1rem)] p-3">
        <DayPicker mode="single" selected={selected} onSelect={(date) => date && pick(date)} month={month} onMonthChange={setMonth} showOutsideDays className={calendarClass} style={calendarStyle} />
        <CalendarFooter canClear={Boolean(value)} onClear={() => { onChange(''); close(); }} onToday={() => pick(new Date())} />
      </PopoverPanel>
    </>
  );
}

export interface DateRangeValue {
  /** "2026-12-01" or "" (open start). */
  from: string;
  /** "2026-12-15" or "" (open end). */
  to: string;
}

/** The range as ISO instants for an API: start of the first day to the end of the last (a lone day covers itself). */
export function rangeToIso(range: DateRangeValue): { from: string; to: string } {
  const fromDay = dateFromKey(range.from);
  const toDay = dateFromKey(range.to) ?? fromDay;
  return {
    from: fromDay ? fromDay.toISOString() : '',
    to: toDay ? new Date(toDay.getFullYear(), toDay.getMonth(), toDay.getDate(), 23, 59, 59, 999).toISOString() : '',
  };
}

const day = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

const PRESETS: { label: string; range: () => [Date, Date] }[] = [
  { label: 'Today', range: () => [day(0), day(0)] },
  { label: 'Yesterday', range: () => [day(-1), day(-1)] },
  { label: 'Last 7 days', range: () => [day(-6), day(0)] },
  { label: 'Last 30 days', range: () => [day(-29), day(0)] },
  {
    label: 'This month',
    range: () => [startOfMonth(day(0)), day(0)],
  },
  {
    label: 'Last month',
    range: () => {
      const first = startOfMonth(day(0));
      return [new Date(first.getFullYear(), first.getMonth() - 1, 1), new Date(first.getFullYear(), first.getMonth(), 0)];
    },
  },
];

/** "1 Dec – 15 Dec 2026", "15 Dec 2026", or the placeholder. */
function rangeLabel(from?: Date, to?: Date): string | null {
  if (!from && !to) return null;
  if (from && to && dateKey(from) === dateKey(to)) return shortDate(from);
  if (from && to) return `${shortDate(from, from.getFullYear() !== to.getFullYear())} – ${shortDate(to)}`;
  return from ? `From ${shortDate(from)}` : `Until ${shortDate(to!)}`;
}

/**
 * A date range for list filters: quick picks (today, last 7 days, this month…)
 * beside a calendar where the first click sets the start and the second the end.
 */
export function DateRangePicker({
  value,
  onChange,
  placeholder = 'Any date',
  ariaLabel = 'Date range',
  noFuture = false,
  className,
}: {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  placeholder?: string;
  ariaLabel?: string;
  /** Records can't be in the future: grey out days after today. */
  noFuture?: boolean;
  className?: string;
}) {
  const id = useId();
  const { anchorRef, panelRef, open, setOpen, close } = usePopover<HTMLButtonElement>();
  const from = dateFromKey(value.from);
  const to = dateFromKey(value.to);
  const [draft, setDraft] = useState<DateRange | undefined>(from ? { from, to } : undefined);
  const [month, setMonth] = useState(() => startOfMonth(from ?? new Date()));

  useEffect(() => {
    if (!open) return;
    setDraft(from ? { from, to } : undefined);
    setMonth(startOfMonth(to ?? from ?? new Date()));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when it opens
  }, [open]);

  const apply = (start?: Date, end?: Date) => {
    onChange({ from: start ? dateKey(start) : '', to: end ? dateKey(end) : start ? dateKey(start) : '' });
    close();
  };
  const label = rangeLabel(from, to);
  const activePreset = PRESETS.find((p) => {
    const [a, b] = p.range();
    return value.from === dateKey(a) && value.to === dateKey(b);
  });

  return (
    <div className={cn('relative min-w-0', className)}>
      <button ref={anchorRef} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={cn(fieldClass, 'pr-9', open && 'border-gold/50')}>
        <CalendarDays size={16} className="shrink-0 text-gold" aria-hidden="true" />
        <span className={cn('min-w-0 flex-1 truncate', !label && 'text-gray-500')}>{activePreset?.label ?? label ?? placeholder}</span>
        {!label && <ChevronDown size={15} className={cn('shrink-0 text-gray-500 transition-transform', open && 'rotate-180 text-gold')} aria-hidden="true" />}
      </button>
      {label && (
        <button type="button" aria-label="Clear dates" onClick={() => onChange({ from: '', to: '' })} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 hover:bg-surface-raised hover:text-white">
          <X size={14} />
        </button>
      )}

      <PopoverPanel open={open} anchorRef={anchorRef} panelRef={panelRef} id={id} role="dialog" aria-label={ariaLabel} align="end" className="max-w-[calc(100vw-1rem)] p-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-wrap gap-1.5 sm:w-36 sm:flex-col sm:border-r sm:border-border sm:pr-3">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => apply(...preset.range())}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-left text-xs font-semibold transition-colors',
                  activePreset === preset ? 'bg-gold/10 text-gold' : 'text-gray-300 hover:bg-surface-raised hover:text-white',
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="w-[18.5rem]">
            <DayPicker
              mode="range"
              selected={draft}
              onSelect={(range) => {
                setDraft(range);
                if (range?.from && range.to && dateKey(range.from) !== dateKey(range.to)) apply(range.from, range.to);
              }}
              month={month}
              onMonthChange={setMonth}
              disabled={noFuture ? { after: new Date() } : undefined}
              weekStartsOn={1}
              showOutsideDays
              className={calendarClass}
              style={calendarStyle}
            />
            <p className="px-1 text-xs text-gray-500">
              {draft?.from ? `From ${shortDate(draft.from)}: pick the last day, or apply this one day.` : 'Pick the first day, then the last.'}
            </p>
            <CalendarFooter
              canClear={Boolean(label || draft?.from)}
              onClear={() => apply()}
              onToday={draft?.from ? () => apply(draft.from, draft.to ?? draft.from) : undefined}
              todayLabel="Apply"
            />
          </div>
        </div>
      </PopoverPanel>
    </div>
  );
}
