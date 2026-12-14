import { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { humanize } from '@/lib/status';
import type { UserRole, UserStatus } from '@/types/user';
import type { TripStatus } from '@/types/booking';

type BadgeVariant =
  | 'default'
  | UserStatus
  | UserRole
  | TripStatus
  | 'courier';

const variantClasses: Record<string, string> = {
  // User status
  active: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  suspended: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  deactivated: 'bg-red-500/15 text-red-400 border-red-500/30',
  // User roles
  user: 'bg-white/10 text-white/60 border-white/20',
  driver: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  staff: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  sub_admin: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  admin: 'bg-gold/15 text-gold border-gold/30',
  // Trip status
  pending: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  confirmed: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  in_progress: 'bg-gold/15 text-gold border-gold/30',
  partially_paid: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  pending_payment: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  cancelled: 'bg-red-500/15 text-red-400 border-red-500/30',
  // Misc
  courier: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  default: 'bg-white/10 text-white/60 border-white/20',
};

const labelMap: Record<string, string> = {
  user: 'Customer',
  sub_admin: 'Sub-admin',
  in_progress: 'In progress',
  partially_paid: 'Part paid',
  pending_payment: 'Awaiting payment',
};

/** The word a badge shows for a role or status ("user" → "Customer"). */
export const badgeLabel = (value: string) => labelMap[value] ?? humanize(value);

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  label?: string;
}

export function Badge({
  variant = 'default',
  label,
  className,
  children,
  ...props
}: BadgeProps) {
  const display =
    label ??
    (children as string) ??
    badgeLabel(variant as string);

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        variantClasses[variant as string] ?? variantClasses.default,
        className
      )}
      {...props}
    >
      {display}
    </span>
  );
}
