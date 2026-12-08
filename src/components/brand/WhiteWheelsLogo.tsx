import { cn } from '@/lib/utils';

/** Emblem polygons (viewBox "200 200 680 680"), shared with vehicle livery decals. */
export const WHITE_WHEELS_EMBLEM_POINTS = [
  '840 406.73 722.16 846.45 623.58 789.53 741.43 349.81 840 406.73',
  '647.97 486.27 647.24 488.96 618.5 596.18 540.03 550.86 461.5 596.2 432.76 488.94 432.04 486.27 540 423.95 647.97 486.27',
  '603.78 651.15 574.31 761.08 540.03 741.28 505.69 761.11 476.22 651.15 540 614.34 603.78 651.15',
  '456.42 789.56 357.84 846.47 240 406.73 338.57 349.81 456.42 789.56',
  '692.15 321.37 662.69 431.29 540 360.46 417.31 431.29 387.85 321.37 540 233.53 692.15 321.37',
] as const;

interface WhiteWheelsLogoProps {
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

/**
 * Official White Wheels shield/chevron emblem sourced directly from Logos/SVG/Artboard 19.svg
 */
export function WhiteWheelsLogo({
  className = 'h-9 w-9',
  showWordmark = false,
  wordmarkClassName,
}: WhiteWheelsLogoProps) {
  return (
    <span className="inline-flex items-center gap-3 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="200 200 680 680"
        className={cn('shrink-0', className)}
        aria-hidden="true"
      >
        {WHITE_WHEELS_EMBLEM_POINTS.map((points) => (
          <polygon key={points} fill="#FAAC18" points={points} />
        ))}
      </svg>
      {showWordmark && (
        <span
          className={cn(
            'font-display text-xl font-bold tracking-tight text-white',
            wordmarkClassName
          )}
        >
          White Wheels
        </span>
      )}
    </span>
  );
}
