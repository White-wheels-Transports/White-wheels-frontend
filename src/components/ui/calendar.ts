import type { CSSProperties } from 'react';
import 'react-day-picker/style.css';

/** Shared look for every calendar (booking date/time, date, and date-range pickers). */
export const calendarStyle = {
  '--rdp-accent-color': '#ffaa00',
  '--rdp-accent-background-color': 'rgba(255, 170, 0, 0.14)',
  '--rdp-day-height': '2.5rem',
  '--rdp-day-width': '2.5rem',
  '--rdp-day_button-height': '2.25rem',
  '--rdp-day_button-width': '2.25rem',
  '--rdp-day_button-border-radius': '0.75rem',
  '--rdp-nav-height': '2.5rem',
  '--rdp-today-color': '#ffaa00',
  '--rdp-range_middle-background-color': 'rgba(255, 170, 0, 0.14)',
  '--rdp-range_start-date-background-color': '#ffaa00',
  '--rdp-range_end-date-background-color': '#ffaa00',
  '--rdp-range_start-color': '#000',
  '--rdp-range_end-color': '#000',
} as CSSProperties;

export const calendarClass =
  'mx-auto text-gray-300 [&_.rdp-button_next]:rounded-lg [&_.rdp-button_next:hover]:bg-surface-raised [&_.rdp-button_previous]:rounded-lg [&_.rdp-button_previous:hover]:bg-surface-raised [&_.rdp-day_button]:rounded-xl [&_.rdp-day_button:hover]:bg-gold/10 [&_.rdp-day_button:hover]:text-gold [&_.rdp-day_button:focus-visible]:outline [&_.rdp-day_button:focus-visible]:outline-2 [&_.rdp-day_button:focus-visible]:outline-gold [&_.rdp-selected_.rdp-day_button]:bg-gold [&_.rdp-selected_.rdp-day_button]:text-black [&_.rdp-range_middle_.rdp-day_button]:!bg-transparent [&_.rdp-range_middle_.rdp-day_button]:!text-gold';

/** "2026-12-15" for a local date (what our date fields hold). */
export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The local date in "2026-12-15" or "2026-12-15T09:30"; undefined if not a date. */
export function dateFromKey(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

export const longDate = (date: Date) =>
  new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date);

export const shortDate = (date: Date, withYear = true) =>
  new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).format(date);
