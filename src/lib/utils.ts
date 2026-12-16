import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { VehicleType } from '@/types/booking';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** ₦476,502 for whole naira, ₦476,502.50 when there are kobo (never ₦476,502.5). */
export function formatCurrency(amount: number): string {
  const digits = Number.isInteger(Math.round(amount * 100) / 100) ? 0 : 2;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: 'NGN', minimumFractionDigits: digits, maximumFractionDigits: 2,
  }).format(amount);
}

/** "16 Dec 2026, 09:30" in Lagos time, or `fallback` when there is no valid date. */
export function formatDateTime(value?: string | null, fallback = 'Not provided'): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(date);
}

/** ₦1.2M, ₦476.5K: short naira for axes and tight spaces. */
export function formatNairaCompact(amount: number, digits = 2): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: 'NGN', notation: 'compact', maximumFractionDigits: digits,
  }).format(amount);
}

/**
 * Naira that stays readable as it grows: exact whole naira under ₦1M
 * (₦476,503), then compact (₦1.26M, ₦125.55M, ₦1.26B). Pair it with the exact
 * value in a title where the precise figure matters.
 */
export function formatNairaShort(amount: number): string {
  return Math.abs(amount) < 1_000_000 ? formatCurrency(Math.round(amount)) : formatNairaCompact(amount);
}

export function getInitials(name: string): string {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

export function getVehicleForGroupSize(size: number): VehicleType {
  if (size <= 4) return 'car';
  if (size <= 18) return 'bus_hiace';
  return 'bus_coaster';
}

export function timeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
