import { useEffect, useState } from 'react';

/**
 * The value, once it has stopped changing for `ms`. Put the debounced value in
 * a query key so typing "adebayo" sends one search request, not seven (each
 * search is a case-insensitive scan on the server).
 */
export function useDebounced<T>(value: T, ms = 350): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
