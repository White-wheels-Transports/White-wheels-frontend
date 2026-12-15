'use client';

import { useEffect, useId, useState } from 'react';
import { CalendarDays, ChevronDown, Clock3 } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import { calendarClass, calendarStyle, dateFromKey, dateKey, longDate, startOfMonth } from './calendar';
import { CalendarFooter } from './DatePicker';
import { PopoverPanel, usePopover } from './Popover';

interface DateTimePickerProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  minValue?: string;
}

function timeFromValue(value?: string | null): string {
  const time = value?.slice(11, 16);
  return time && /^\d{2}:\d{2}$/.test(time) ? time : '09:00';
}

/** Date (calendar) and time for a trip, as "2026-12-15T09:30" in local time. */
export function DateTimePicker({ label, value, onChange, minValue }: DateTimePickerProps) {
  const id = useId();
  const { anchorRef, panelRef, open, setOpen, close } = usePopover<HTMLButtonElement>();
  const selectedDate = dateFromKey(value);
  const minDate = dateFromKey(minValue);
  const minTime = timeFromValue(minValue);
  const [time, setTime] = useState(() => timeFromValue(value));
  const [month, setMonth] = useState(() => startOfMonth(selectedDate ?? minDate ?? new Date()));

  useEffect(() => {
    if (!value) return;
    setTime(timeFromValue(value));
    const date = dateFromKey(value);
    if (date) setMonth(startOfMonth(date));
  }, [value]);

  const isMinDay = (date?: Date) => Boolean(date && minDate && dateKey(date) === dateKey(minDate));
  const minTimeForSelectedDay = isMinDay(selectedDate) ? minTime : undefined;

  function selectDate(date: Date) {
    const key = dateKey(date);
    if (minDate && key < dateKey(minDate)) return;
    const nextTime = isMinDay(date) && time < minTime ? minTime : time;
    setTime(nextTime);
    onChange(`${key}T${nextTime}`);
    close();
  }

  function updateTime(nextTime: string) {
    if (minTimeForSelectedDay && nextTime < minTime) return;
    setTime(nextTime);
    if (selectedDate) onChange(`${dateKey(selectedDate)}T${nextTime}`);
  }

  const formattedTime = selectedDate
    ? new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' }).format(new Date(`${dateKey(selectedDate)}T${time}`))
    : null;

  return (
    <div className="relative min-w-0">
      <p className="text-sm text-gray-400">{label}</p>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_10rem] gap-2">
        <button
          ref={anchorRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-3 text-left text-white transition-colors hover:border-gold/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <CalendarDays size={17} className="shrink-0 text-gold" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm">{selectedDate ? longDate(selectedDate) : 'Choose a date'}</span>
          <ChevronDown size={15} className={`shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <label className="relative flex items-center rounded-xl border border-border bg-surface px-3 transition-colors focus-within:border-gold/50 focus-within:ring-2 focus-within:ring-gold/30">
          <Clock3 size={16} className="shrink-0 text-gold" aria-hidden="true" />
          <input
            type="time"
            aria-label={`${label} time`}
            value={time}
            min={minTimeForSelectedDay}
            onChange={(event) => updateTime(event.target.value)}
            className="min-w-0 w-full bg-transparent py-3 pl-2 text-sm text-white focus:outline-none"
          />
        </label>
      </div>
      {formattedTime && <p className="mt-1 text-right text-xs text-gray-500">Local time · {formattedTime}</p>}

      <PopoverPanel open={open} anchorRef={anchorRef} panelRef={panelRef} id={id} role="dialog" aria-label={`Choose ${label.toLowerCase()}`} className="w-80 max-w-[calc(100vw-1rem)] p-3">
        <DayPicker
          mode="single"
          selected={selectedDate}
          onSelect={(date) => date && selectDate(date)}
          month={month}
          onMonthChange={setMonth}
          disabled={minDate ? { before: minDate } : undefined}
          showOutsideDays
          className={calendarClass}
          style={calendarStyle}
        />
        <CalendarFooter
          canClear={Boolean(value)}
          onClear={() => {
            onChange(null);
            close();
          }}
          todayDisabled={Boolean(minDate && dateKey(new Date()) < dateKey(minDate))}
          onToday={() => selectDate(new Date())}
        />
      </PopoverPanel>
    </div>
  );
}
