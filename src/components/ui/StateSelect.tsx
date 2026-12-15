'use client';

import type { StateOption } from '@/lib/api/pricing';
import { Select } from './Select';

interface StateSelectProps {
  value: string;
  options: StateOption[];
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  required?: boolean;
  /** Adds a first option with an empty value (e.g. "All origins"). */
  clearLabel?: string;
  className?: string;
}

/** A Nigerian state, searchable by name. */
export function StateSelect({ options, clearLabel, ...props }: StateSelectProps) {
  return (
    <Select
      {...props}
      searchable
      searchPlaceholder="Search states"
      emptyText="No matching states."
      options={[
        ...(clearLabel ? [{ value: '', label: clearLabel }] : []),
        ...options.map((o) => ({ value: o.slug, label: o.name })),
      ]}
    />
  );
}
