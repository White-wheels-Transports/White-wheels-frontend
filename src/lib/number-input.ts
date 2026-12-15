/**
 * Number fields are plain text fields: no spinner arrows, no scroll-wheel or
 * locale surprises, and the phone shows its number pad. Keep the typed text in
 * state and convert with Number() when sending.
 */
export const wholeNumberInput = { type: 'text', inputMode: 'numeric', autoComplete: 'off' } as const;
export const decimalInput = { type: 'text', inputMode: 'decimal', autoComplete: 'off' } as const;
/** Phone number pads have no minus key, so numbers that can go below zero get the normal keyboard. */
export const signedNumberInput = { type: 'text', inputMode: 'text', autoComplete: 'off' } as const;

/** What the user typed, kept to digits (one "." with at most `decimals` places, and a leading "-" when `signed`). */
export function digitsOnly(raw: string, decimals = 0, signed = false): string {
  const sign = signed && raw.trimStart().startsWith('-') ? '-' : '';
  const cleaned = raw.replace(decimals > 0 ? /[^\d.]/g : /\D/g, '');
  if (decimals === 0) return sign + cleaned;
  const [whole, ...rest] = cleaned.split('.');
  return sign + (rest.length ? `${whole}.${rest.join('').slice(0, decimals)}` : whole);
}
