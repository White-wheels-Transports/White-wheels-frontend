'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { CalendarDays, ChevronDown, Clock3 } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';

interface DateTimePickerProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  minValue?: string;
}

function dateFromValue(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function timeFromValue(value?: string | null): string {
  const time = value?.slice(11, 16);
  return time && /^\d{2}:\d{2}$/.test(time) ? time : '09:00';
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

const calendarStyle = {
  '--rdp-accent-color': '#ffaa00',
  '--rdp-accent-background-color': 'rgba(255, 170, 0, 0.14)',
  '--rdp-day-height': '2.5rem',
  '--rdp-day-width': '2.5rem',
  '--rdp-day_button-height': '2.25rem',
  '--rdp-day_button-width': '2.25rem',
  '--rdp-day_button-border-radius': '0.75rem',
  '--rdp-nav-height': '2.5rem',
  '--rdp-today-color': '#ffaa00',
} as CSSProperties;

export function DateTimePicker({ label, value, onChange, minValue }: DateTimePickerProps) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedDate = dateFromValue(value);
  const minDate = dateFromValue(minValue);
  const minTime = timeFromValue(minValue);
  const [time, setTime] = useState(() => timeFromValue(value));
  const [month, setMonth] = useState(() => startOfMonth(selectedDate ?? minDate ?? new Date()));
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!value) return;
    setTime(timeFromValue(value));
    const date = dateFromValue(value);
    if (date) setMonth(startOfMonth(date));
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const minTimeForSelectedDay =
    selectedDate && minDate && dateKey(selectedDate) === dateKey(minDate) ? minTime : undefined;

  function selectDate(date: Date) {
    const key = dateKey(date);
    if (minDate && key < dateKey(minDate)) return;
    const nextTime = minTimeForDate(date) && time < minTime ? minTime : time;
    setTime(nextTime);
    onChange(`${key}T${nextTime}`);
    setIsOpen(false);
  }

  function minTimeForDate(date: Date) {
    return minDate && dateKey(date) === dateKey(minDate);
  }

  function updateTime(nextTime: string) {
    if (minTimeForSelectedDay && nextTime < minTime) return;
    setTime(nextTime);
    if (selectedDate) onChange(`${dateKey(selectedDate)}T${nextTime}`);
  }

  function selectToday() {
    const today = new Date();
    if (!minDate || dateKey(today) >= dateKey(minDate)) selectDate(today);
  }

  const dateLabel = selectedDate
    ? new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(selectedDate)
    : 'Choose a date';
  const formattedTime = selectedDate
    ? new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' }).format(
        new Date(`${dateKey(selectedDate)}T${time}`),
      )
    : null;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <p className="text-sm text-gray-400">{label}</p>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_10rem] gap-2">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-3 text-left text-white transition-colors hover:border-gold/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <CalendarDays size={17} className="shrink-0 text-gold" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm">{dateLabel}</span>
          <ChevronDown size={15} className={`shrink-0 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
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

      {isOpen && (
        <div
          id={id}
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()}`}
          className="absolute left-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-3 shadow-2xl shadow-black/50"
        >
          <DayPicker
            mode="single"
            selected={selectedDate}
            onSelect={(date) => date && selectDate(date)}
            month={month}
            onMonthChange={setMonth}
            disabled={minDate ? { before: minDate } : undefined}
            showOutsideDays
            className="mx-auto text-gray-300 [&_.rdp-button_next]:rounded-lg [&_.rdp-button_next:hover]:bg-surface-raised [&_.rdp-button_previous]:rounded-lg [&_.rdp-button_previous:hover]:bg-surface-raised [&_.rdp-day_button]:rounded-xl [&_.rdp-day_button:hover]:bg-gold/10 [&_.rdp-day_button:hover]:text-gold [&_.rdp-day_button:focus-visible]:outline [&_.rdp-day_button:focus-visible]:outline-2 [&_.rdp-day_button:focus-visible]:outline-gold [&_.rdp-selected_.rdp-day_button]:bg-gold [&_.rdp-selected_.rdp-day_button]:text-black"
            style={calendarStyle}
          />
          <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setIsOpen(false);
              }}
              disabled={!value}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-400 hover:bg-surface-raised hover:text-white disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={selectToday}
              disabled={Boolean(minDate && dateKey(new Date()) < dateKey(minDate))}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold/10 disabled:opacity-40"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
