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
