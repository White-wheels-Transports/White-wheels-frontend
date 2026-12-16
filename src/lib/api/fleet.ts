import { apiClient } from './client';

// ------------------------------------------------------------------ customer

export interface CustomerAssignment {
  driver: { name: string; phone: string };
  vehicle: { type: string; model: string | null; colour: string; plate: string };
  pickupAt: string;
}

export interface BookingDriver {
  assigned: boolean;
  items: CustomerAssignment[];
}

export async function getBookingDriver(bookingId: string): Promise<BookingDriver> {
  const { data } = await apiClient.get<{ data: BookingDriver }>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/driver`);
  return data.data;
}

// ------------------------------------------------------------------ staff

export interface Driver {
  id: string;
  name: string;
  phone: string;
  active: boolean;
  notes: string | null;
  createdAt: string;
}

export interface FleetVehicle {
  id: string;
  vehicleTypeSlug: string;
  vehicleTypeName: string;
  model: string | null;
  colour: string;
  plate: string;
  active: boolean;
  createdAt: string;
}

export interface Assignment {
  id: string;
  bookingId: string;
  bookingReference: string;
  status: 'active' | 'released';
  driver: { id: string; name: string; phone: string };
  vehicle: { id: string; typeSlug: string; typeName: string; model: string | null; colour: string; plate: string };
  pickupAt: string;
  windowStart: string;
  windowEnd: string;
  releasedAt: string | null;
  releaseReason: string | null;
  createdAt: string;
}

export interface BookingAssignments {
  active: Assignment[];
  history: Assignment[];
  /** How many vehicles the booking paid for (each needs a driver). */
  needed: number;
}

export interface AssignmentConflict {
  resource: 'driver' | 'vehicle';
  bookingId: string;
  bookingReference: string;
  serviceType: 'ride' | 'courier';
  pickupAt: string;
  windowStart: string;
  windowEnd: string;
}

export const fleetKeys = {
  drivers: (q: Record<string, unknown> = {}) => ['fleet', 'drivers', q] as const,
  vehicles: (q: Record<string, unknown> = {}) => ['fleet', 'vehicles', q] as const,
  booking: (id: string) => ['fleet', 'booking', id] as const,
  customer: (id: string) => ['fleet', 'customer', id] as const,
};

export interface FleetListQuery {
  search?: string;
  includeInactive?: boolean;
  vehicleType?: string;
}

export async function listDrivers(q: FleetListQuery = {}): Promise<Driver[]> {
  const { data } = await apiClient.get<{ data: Driver[] }>('/api/v1/admin/drivers', { params: q });
  return data.data;
}

export async function createDriver(body: { name: string; phone: string; notes?: string }): Promise<Driver> {
  const { data } = await apiClient.post<{ data: Driver }>('/api/v1/admin/drivers', body);
  return data.data;
}

export async function updateDriver(
  id: string,
  body: Partial<{ name: string; phone: string; notes: string; active: boolean }>,
): Promise<Driver> {
  const { data } = await apiClient.patch<{ data: Driver }>(`/api/v1/admin/drivers/${encodeURIComponent(id)}`, body);
  return data.data;
}

export async function listFleetVehicles(q: FleetListQuery = {}): Promise<FleetVehicle[]> {
  const { data } = await apiClient.get<{ data: FleetVehicle[] }>('/api/v1/admin/fleet-vehicles', { params: q });
  return data.data;
}

export async function createFleetVehicle(body: {
  vehicleType: string;
  model?: string;
  colour: string;
  plate: string;
}): Promise<FleetVehicle> {
  const { data } = await apiClient.post<{ data: FleetVehicle }>('/api/v1/admin/fleet-vehicles', body);
  return data.data;
}

export async function updateFleetVehicle(
  id: string,
  body: Partial<{ model: string; colour: string; plate: string; active: boolean }>,
): Promise<FleetVehicle> {
  const { data } = await apiClient.patch<{ data: FleetVehicle }>(`/api/v1/admin/fleet-vehicles/${encodeURIComponent(id)}`, body);
  return data.data;
}

export async function getBookingAssignments(bookingId: string): Promise<BookingAssignments> {
  const { data } = await apiClient.get<{ data: BookingAssignments }>(
    `/api/v1/admin/bookings/${encodeURIComponent(bookingId)}/assignments`,
  );
  return data.data;
}

export async function assignDriver(
  bookingId: string,
  body: { driverId: string; vehicleId: string; replaceId?: string },
): Promise<Assignment> {
  const { data } = await apiClient.post<{ data: Assignment }>(
    `/api/v1/admin/bookings/${encodeURIComponent(bookingId)}/assignments`,
    body,
  );
  return data.data;
}

export async function removeAssignment(bookingId: string, assignmentId: string): Promise<void> {
  await apiClient.delete(
    `/api/v1/admin/bookings/${encodeURIComponent(bookingId)}/assignments/${encodeURIComponent(assignmentId)}`,
  );
}

export async function completeTrip(bookingId: string, note?: string): Promise<unknown> {
  const { data } = await apiClient.post<{ data: unknown }>(
    `/api/v1/admin/bookings/${encodeURIComponent(bookingId)}/complete`,
    note ? { note } : {},
  );
  return data.data;
}

export const RELEASE_LABEL: Record<string, string> = {
  completed: 'Trip completed',
  cancelled: 'Booking cancelled',
  expired: 'Booking expired',
  rescheduled: 'Trip rescheduled',
  replaced: 'Driver changed',
  removed: 'Removed by staff',
};
