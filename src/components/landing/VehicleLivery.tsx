import { WHITE_WHEELS_EMBLEM_POINTS } from '@/components/brand/WhiteWheelsLogo';
import type { VehicleType } from '@/types/booking';

/**
 * Where the White Wheels livery sits on each fleet photo (all photos are
 * 1376x768). Positions are % of the photo, so the decal stays on the panel at
 * any stage size. `skew` follows the body's perspective; `paint` picks the ink
 * that reads on that panel.
 */
interface Decal {
  /** Centre of the decal, % of photo width / height */
  x: number;
  y: number;
  /** Decal width, % of photo width */
  width: number;
  /** Perspective tilt along the side of the body, degrees */
  skew: number;
  paint: 'light' | 'dark';
  /** Emblem only (small panels) */
  emblemOnly?: boolean;
}

const LIVERY: Record<VehicleType, Decal[]> = {
  // Across the front and rear doors
  car: [{ x: 64.5, y: 56, width: 20, skew: -3, paint: 'light' }],
  // Side panel under the passenger windows
  bus_hiace: [{ x: 73, y: 57.5, width: 21, skew: -3, paint: 'light' }],
  bus_hiace_18: [{ x: 68, y: 56, width: 20, skew: -4, paint: 'light' }],
  // Between the window line and the gold waist stripe
  bus_coaster: [{ x: 36, y: 53.5, width: 25, skew: 4.5, paint: 'light' }],
  // Cargo box face + fairing emblem
  bike: [
    { x: 36, y: 34.5, width: 11.5, skew: 0, paint: 'dark' },
    { x: 50.5, y: 55, width: 4.5, skew: -6, paint: 'dark', emblemOnly: true },
  ],
};

function LiveryMark({ decal }: { decal: Decal }) {
  const ink = decal.paint === 'light' ? '#0F172A' : '#F1F5F9';
  const viewBox = decal.emblemOnly ? '0 0 100 100' : '0 0 430 100';
  return (
    <svg
      viewBox={viewBox}
      className="block h-auto w-full"
      aria-hidden="true"
    >
      <svg x="2" y="4" width="92" height="92" viewBox="200 200 680 680">
        {WHITE_WHEELS_EMBLEM_POINTS.map((points) => (
          <polygon key={points} fill="#FAAC18" points={points} />
        ))}
      </svg>
      {!decal.emblemOnly && (
        <>
          <text
            x="108"
            y="64"
            fill={ink}
            fontFamily="var(--font-display), var(--font-inter), system-ui, sans-serif"
            fontWeight="700"
            fontSize="46"
            letterSpacing="2"
            textLength="316"
            lengthAdjust="spacingAndGlyphs"
          >
            WHITE WHEELS
          </text>
          <rect x="110" y="78" width="312" height="5" rx="2.5" fill="#FAAC18" />
        </>
      )}
    </svg>
  );
}

/**
 * White Wheels livery applied on top of a fleet photo. Render it inside the
 * element that moves/flips with the photo; `flipped` keeps the lettering
 * readable when the photo is mirrored.
 */
export function VehicleLivery({ vehicle, flipped }: { vehicle: VehicleType; flipped: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {LIVERY[vehicle].map((decal, index) => (
        <div
          key={index}
          className={`absolute ${
            // Multiply on white paint so reflections and panel shading show through the decal
            decal.paint === 'light' ? 'mix-blend-multiply' : 'opacity-95'
          }`}
          style={{
            left: `${decal.x}%`,
            top: `${decal.y}%`,
            width: `${decal.width}%`,
            transform: `translate(-50%, -50%) skewY(${decal.skew}deg)${flipped ? ' scaleX(-1)' : ''}`,
          }}
        >
          <LiveryMark decal={decal} />
        </div>
      ))}
    </div>
  );
}
