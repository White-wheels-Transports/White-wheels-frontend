export type VehicleType = 'car' | 'bus_hiace' | 'bus_hiace_18' | 'bus_coaster' | 'bike';
export type TripType = 'one_way' | 'round_trip_wait' | 'drop_and_return_later';

/** Labels for the trip types the API accepts. Both round-trip kinds need a return date. */
export const TRIP_TYPES: { value: TripType; label: string; description: string }[] = [
  { value: 'one_way', label: 'One way', description: 'Drop-off only, no return leg.' },
  { value: 'round_trip_wait', label: 'Round trip (driver waits)', description: 'The driver waits at the destination and brings you back.' },
  { value: 'drop_and_return_later', label: 'Drop & return later', description: 'Dropped off now, picked up again on a later date.' },
];

export const tripTypeLabel = (value: string | null | undefined) =>
  TRIP_TYPES.find((t) => t.value === value)?.label ?? 'Trip type not selected';

export const needsReturnDate = (value: string | null | undefined) =>
  value === 'round_trip_wait' || value === 'drop_and_return_later';
export type TripStatus =
  | 'draft'
  | 'pending_payment'
  | 'partially_paid'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';
export type BookingType = 'ride' | 'courier';

export type ParcelSize = 'small' | 'medium' | 'large';
export const PARCEL_SIZE_LABEL: Record<ParcelSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

/** What a courier order carries and who receives it (null on rides). */
export interface CourierDetails {
  goodsDescription: string;
  sizeCategory: ParcelSize;
  recipientName: string;
  recipientPhone: string;
}

export interface Participant { id: string; fullName: string; email?: string; phone?: string; }

/** One vehicle type in a booking's fleet. */
export interface VehicleLine {
  vehicleTypeId: string;
  slug: string;
  name: string;
  seatCapacity: number;
  quantity: number | null;
}

/** Why a draft can't be booked as it is (fleet changed, dates too close, price hold ended). */
export interface DraftIssue {
  code: 'VEHICLE_UNAVAILABLE' | 'QUANTITY_OVER_LIMIT' | 'NOT_ENOUGH_FREE' | 'SEATS_SHORT' | 'PICKUP_TOO_SOON' | 'PRICE_EXPIRED';
  message: string;
  fix: 'vehicles' | 'dates' | 'price';
  severity: 'blocking' | 'info';
  vehicleType?: string;
}

export interface Booking {
  id: string;
  reference: string;
  type: BookingType;
  tripType: TripType | null;
  status: TripStatus;
  /** The whole fleet, one line per vehicle type (also filled for single-type bookings). */
  vehicles?: VehicleLine[];
  /** Only set when the fleet has a single vehicle type. */
  vehicleTypeId: string | null;
  vehicleType: { slug: string; name: string; seatCapacity: number } | null;
  pickupLocation: string | null;
  dropoffLocation: string | null;
  pickupDate: string | null;
  returnDate?: string | null;
  courier?: CourierDetails | null;
  pickupMode?: string | null;
  originState?: string | null;
  destinationState?: string | null;
  quantity?: number | null;
  groupSize: number | null;
  passengerCountConfirmed?: boolean;
  participants?: Participant[];
  totalAmount: number;
  amountPaid: number;
  balanceDue?: number;
  balanceDueAt?: string | null;
  /** Made by our team on the customer's behalf (shown as "Booked for you"). */
  createdByStaff?: boolean;
  /** Drafts / unpaid checkouts: when they lapse if nothing else happens. */
  expiresAt?: string | null;
  /** Drafts only: what must change before it can be booked. */
  issues?: DraftIssue[];
  createdAt: string;
}

export interface AdminBookingRow {
  id: string;
  reference: string;
  status: TripStatus;
  paymentStatus: string;
  type: BookingType;
  tripType: string | null;
  customer: { name: string; email: string | null; phone: string | null };
  vehicleType: { slug: string; name: string } | null;
  vehicles?: VehicleLine[];
  vehicleSummary?: string;
  quantity: number | null;
  groupSize: number | null;
  pickupLocation: string | null;
  dropoffLocation: string | null;
  route: { originState: string | null; destinationState: string | null };
  pickupDate: string | null;
  totalAmount: number;
  amountPaid: number;
  amountRefunded: number;
  balanceDue: number;
  createdByStaff: boolean;
  belowTargetMargin: boolean;
  createdAt: string;
}

export interface AdminBookingDetail {
  /** Drafts only: what changed since it was made. */
  issues?: DraftIssue[];
  booking: {
    id: string;
    reference: string;
    type: BookingType;
    tripType: string | null;
    status: TripStatus;
    paymentStatus: string;
    customer: { name: string; email: string | null; phone: string | null };
    vehicleType: { slug: string; name: string; seatCapacity: number } | null;
    vehicles?: VehicleLine[];
    quantity: number | null;
    originState: string | null;
    destinationState: string | null;
    pickupLocation: string | null;
    dropoffLocation: string | null;
    pickupDate: string | null;
    returnDate: string | null;
    courier: CourierDetails | null;
    pickupMode: string | null;
    groupSize: number | null;
    passengerCountConfirmed: boolean;
    participants: { id: string; fullName: string; email: string | null; phone: string | null }[];
    totalAmount: number;
    amountPaid: number;
    amountRefunded: number;
    balanceDue: number;
    estimatedCost: number | null;
    estimatedMarginPercent: number | null;
    belowTargetMargin: boolean;
    /** The customer account it belongs to; null for a walk-in guest. */
    organizerId: string | null;
    createdByStaff: boolean;
    cancellationReason: string | null;
    createdAt: string;
    statusHistory: { from: string | null; to: string; at: string; actorId: string | null; reason: string | null }[];
  };
  quote: {
    totalKobo: number;
    subtotalKobo: number;
    adjustmentsKobo: number;
    serviceFeeKobo: number;
    taxKobo: number;
    lineItems: QuoteLineItem[];
    internalCost: { driverKobo: number; fuelKobo: number; allowanceKobo: number; totalKobo: number };
    marginPercent: number;
    belowTargetMargin: boolean;
  } | null;
  payments: {
    id: string;
    reference: string;
    provider: string;
    type: string;
    channel: string | null;
    amountKobo: number;
    status: string;
    paidAt: string | null;
    failureReason: string | null;
    offline: { method: string; externalReference: string | null; note: string | null } | null;
    createdAt: string;
  }[];
  refunds: {
    id: string;
    reference: string;
    paymentId: string;
    /** Provider of the original payment: the refund goes back through it. */
    provider: string;
    amountKobo: number;
    status: string;
    basis: string;
    reason: string;
    createdAt: string;
    processedAt: string | null;
    checkedAt?: string | null;
    retryOf?: string | null;
    retriedBy?: string | null;
  }[];
  statusHistory: { from: string | null; to: string; at: string; actorId: string | null; reason: string | null }[];
  auditTrail: { id: string; event: string; actorId: string | null; metadata: Record<string, unknown>; createdAt: string; sentence?: string }[];
}

export interface QuoteLineItem {
  code: string;
  label: string;
  amountKobo: number;
  unitLabel: string;
  units: number;
  vehicles: number;
  /** Which vehicle type the line is for (mixed-fleet quotes). */
  vehicleType?: { slug: string; name: string };
}

export interface CreateBookingDto {
  type: BookingType;
  tripType: TripType;
  /** The fleet, e.g. [{ vehicleTypeId: 'car', quantity: 4 }, { vehicleTypeId: 'bus_hiace_18', quantity: 10 }]. */
  vehicles?: { vehicleTypeId: string; quantity: number }[];
  /** Older single-type alternative to `vehicles`. */
  vehicleTypeId?: string;
  quantity?: number;
  originState: string;
  destinationState: string;
  pickupLocation: string;
  dropoffLocation: string;
  pickupDate: string;
  returnDate?: string | null;
  pickupMode?: 'driver_picks_up' | 'meet_at_location';
  groupSize: number;
  passengerCountConfirmed: boolean;
  participants?: Omit<Participant, 'id'>[];
}

export const FLEET = [
  { type: 'car'        as VehicleType, name: 'Toyota Camry',   maxCapacity: 4,  icon: '🚗', description: 'Comfortable sedan for up to 4 passengers', minSize: 1 },
  { type: 'bus_hiace'  as VehicleType, name: 'Toyota Hiace (14-seater)', maxCapacity: 14, icon: '🚐', description: '14-seat minibus; request multiple vehicles for larger groups', minSize: 5 },
  { type: 'bus_hiace_18' as VehicleType, name: 'Toyota Hiace (18-seater)', maxCapacity: 18, icon: '🚐', description: '18-seat high-roof minibus; request multiple vehicles for larger groups', minSize: 5 },
  { type: 'bus_coaster'as VehicleType, name: 'Toyota Coaster', maxCapacity: 28, icon: '🚌', description: '28-seat coach; request multiple vehicles for larger groups', minSize: 19 },
  { type: 'bike'       as VehicleType, name: 'Courier Bike',   maxCapacity: 1,  icon: '🏍️', description: 'Fast parcel delivery — 1 parcel per trip', minSize: 1 },
] as const;
