import { apiClient } from './client';

export interface VehicleImage {
  id: string;
  public_id: string;
  secure_url: string;
  width: number;
  height: number;
  format: string;
  alt_text: string;
  sort_order: number;
}

export interface VehicleImages {
  /** Public Cloudinary cloud name (null until the backend is configured). */
  cloud_name: string | null;
  exterior: VehicleImage[];
  interior: VehicleImage[];
  surroundings: VehicleImage[];
}

/** Public vehicle type from GET /api/v1/vehicle-types (admin-managed on the backend). */
export interface VehicleTypeSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  seatCapacity: number;
  /** null = unlimited (customer picks any quantity). */
  maxQuantity: number | null;
  isActive: boolean;
  sortOrder: number;
  imageFolder: string;
  images?: VehicleImages;
}

export interface VehicleTypeInput {
  name: string;
  slug: string;
  description?: string;
  seatCapacity: number;
  maxQuantity?: number | null;
  imageFolder: string;
  isActive?: boolean;
  sortOrder?: number;
}

/** What GET /vehicle-types/:id/availability returns: a count per day, no overall count. */
export interface VehicleAvailability {
  available: boolean;
  maxQuantity: number | null;
  quantity: number;
  days: { day: string; committed: number; remaining: number | null }[];
}

/**
 * Vehicles free for the whole trip: the lowest daily count, since a vehicle
 * must be free on every day. null when the type has no fleet limit.
 */
export function remainingForTrip(availability: VehicleAvailability): number | null {
  const counts = availability.days
    .map((day) => day.remaining)
    .filter((count): count is number => typeof count === 'number');
  return counts.length ? Math.min(...counts) : null;
}

export async function listVehicleTypes(): Promise<VehicleTypeSummary[]> {
  const { data } = await apiClient.get('/api/v1/vehicle-types');
  return data.data as VehicleTypeSummary[];
}

export async function getPublicVehicleType(idOrSlug: string): Promise<VehicleTypeSummary> {
  const { data } = await apiClient.get(`/api/v1/vehicle-types/${encodeURIComponent(idOrSlug)}`);
  return data.data as VehicleTypeSummary;
}

export async function getVehicleImages(idOrSlug: string): Promise<VehicleImages> {
  const { data } = await apiClient.get(`/api/v1/vehicle-types/${encodeURIComponent(idOrSlug)}/images`);
  return data.data as VehicleImages;
}

export async function listAdminVehicleTypes(): Promise<VehicleTypeSummary[]> {
  const { data } = await apiClient.get('/api/v1/admin/vehicle-types');
  return data.data as VehicleTypeSummary[];
}

export async function createVehicleType(input: VehicleTypeInput): Promise<VehicleTypeSummary> {
  const { data } = await apiClient.post('/api/v1/admin/vehicle-types', input);
  return data.data as VehicleTypeSummary;
}

export async function updateVehicleType(id: string, input: Partial<VehicleTypeInput>): Promise<VehicleTypeSummary> {
  const { data } = await apiClient.patch(`/api/v1/admin/vehicle-types/${id}`, input);
  return data.data as VehicleTypeSummary;
}

export async function updateVehicleAvailability(
  id: string,
  input: { maxQuantity?: number | null; isActive?: boolean },
): Promise<VehicleTypeSummary> {
  const { data } = await apiClient.patch(`/api/v1/admin/vehicle-types/${id}/availability`, input);
  return data.data as VehicleTypeSummary;
}

export async function deleteVehicleType(id: string): Promise<void> {
  await apiClient.delete(`/api/v1/admin/vehicle-types/${id}`);
}

export async function getVehicleAvailability(
  idOrSlug: string,
  from: string,
  to: string,
  quantity = 1,
): Promise<VehicleAvailability> {
  const { data } = await apiClient.get(`/api/v1/vehicle-types/${encodeURIComponent(idOrSlug)}/availability`, {
    params: { from, to, quantity },
  });
  return data.data as VehicleAvailability;
}

export async function uploadVehicleImage(
  vehicleTypeId: string,
  file: File,
  category: 'exterior' | 'interior' | 'surroundings',
  altText?: string,
): Promise<VehicleImage> {
  const form = new FormData();
  form.append('file', file);
  form.append('category', category);
  if (altText) form.append('altText', altText);
  const { data } = await apiClient.post(
    `/api/v1/admin/vehicle-types/${vehicleTypeId}/images`,
    form,
  );
  return data.data as VehicleImage;
}

export async function updateVehicleImage(
  imageId: string,
  input: { altText?: string; sortOrder?: number },
): Promise<VehicleImage> {
  const { data } = await apiClient.patch(`/api/v1/admin/vehicle-images/${imageId}`, input);
  return data.data as VehicleImage;
}

export async function reorderVehicleImages(
  vehicleTypeId: string,
  category: 'exterior' | 'interior' | 'surroundings',
  imageIds: string[],
): Promise<VehicleImage[]> {
  const { data } = await apiClient.put(
    `/api/v1/admin/vehicle-types/${vehicleTypeId}/images/order`,
    { category, imageIds },
  );
  return data.data as VehicleImage[];
}

export async function deleteVehicleImage(imageId: string): Promise<void> {
  await apiClient.delete(`/api/v1/admin/vehicle-images/${imageId}`);
}

export async function syncStagedVehicleImages() {
  const { data } = await apiClient.post('/api/v1/admin/vehicle-images/sync-staging');
  return data.data as { uploaded: string[]; skipped: string[]; rejected: { file: string; reason: string }[] };
}

/** Cloudinary delivery URL with on-the-fly format/quality/size (see backend docs/vehicle-images.md). */
/**
 * A resized, auto-format (AVIF/WebP), auto-quality copy of a Cloudinary image URL.
 * `secure_url` is the original upload (often several MB); thumbnails should never
 * download it. Non-Cloudinary URLs are returned unchanged.
 */
export function cloudinaryResized(secureUrl: string, width: number, height: number): string {
  const marker = '/image/upload/';
  if (!secureUrl.startsWith('https://res.cloudinary.com/') || !secureUrl.includes(marker)) return secureUrl;
  return secureUrl.replace(marker, `${marker}f_auto,q_auto,c_fill,g_auto,w_${width},h_${height}/`);
}

export function cloudinaryUrl(
  cloudName: string,
  publicId: string,
  transforms = 'f_auto,q_auto,w_720,h_420,c_fill,g_auto',
): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms}/${publicId}`;
}
