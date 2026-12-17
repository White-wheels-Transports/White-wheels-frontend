'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  PackageOpen,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import {
  createVehicleType,
  deleteVehicleImage,
  deleteVehicleType,
  listAdminVehicleTypes,
  reorderVehicleImages,
  syncStagedVehicleImages,
  updateVehicleAvailability,
  updateVehicleImage,
  updateVehicleType,
  uploadVehicleImage,
  cloudinaryResized,
  type VehicleImage,
  type VehicleTypeInput,
  type VehicleTypeSummary,
} from '@/lib/api/vehicle-types';
import { useAuthStore } from '@/store/auth';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { digitsOnly, wholeNumberInput } from '@/lib/number-input';

const CATEGORIES = ['exterior', 'interior', 'surroundings'] as const;
type ImageCategory = (typeof CATEGORIES)[number];
const EMPTY_TYPE: VehicleTypeInput = {
  name: '',
  slug: '',
  description: '',
  seatCapacity: 1,
  maxQuantity: null,
  imageFolder: '',
  isActive: true,
  sortOrder: 0,
};

function ImageGallery({ vehicle, refresh }: { vehicle: VehicleTypeSummary; refresh: () => void }) {
  const [category, setCategory] = useState<ImageCategory>('exterior');
  const [altText, setAltText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [orderedIds, setOrderedIds] = useState<string[] | null>(null);
  const images = useMemo(() => vehicle.images?.[category] ?? [], [vehicle.images, category]);
  const shownImages = useMemo(() => {
    if (!orderedIds) return images;
    return [...images].sort((a, b) => orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id));
  }, [images, orderedIds]);
  const canManageImages = ['admin', 'sub_admin'].includes(useAuthStore((s) => s.user?.role ?? ''));
  const upload = useMutation({
    mutationFn: () => file ? uploadVehicleImage(vehicle.id, file, category, altText.trim() || undefined) : Promise.reject(new Error('Choose an image to upload')),
    onSuccess: () => {
      toast.success('Vehicle image uploaded');
      setFile(null);
      setAltText('');
      refresh();
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const remove = useMutation({
    mutationFn: deleteVehicleImage,
    onSuccess: () => { toast.success('Image deleted'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const saveAlt = useMutation({
    mutationFn: ({ imageId, value }: { imageId: string; value: string }) => updateVehicleImage(imageId, { altText: value }),
    onSuccess: () => { toast.success('Image description saved'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const saveOrder = useMutation({
    mutationFn: () => reorderVehicleImages(vehicle.id, category, orderedIds ?? images.map((image) => image.id)),
    onSuccess: () => { setOrderedIds(null); toast.success('Image order saved'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });

  function move(imageId: string, delta: number) {
    const ids = [...(orderedIds ?? images.map((image) => image.id))];
    const index = ids.indexOf(imageId);
    const next = index + delta;
    if (next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    setOrderedIds(ids);
  }

  return (
    <div className="mt-5 border-t border-border pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">Vehicle photos</h3>
          <p className="mt-1 text-xs text-gray-500">Manage Cloudinary images by category.</p>
        </div>
        <Select
          ariaLabel="Photo category"
          value={category}
          onChange={(next) => { setCategory(next); setOrderedIds(null); }}
          className="h-10 w-44 rounded-lg bg-surface-raised"
          options={CATEGORIES.map((item) => ({ value: item, label: item[0].toUpperCase() + item.slice(1) }))}
        />
      </div>

      {canManageImages && (
        <div className="mt-4 grid gap-3 rounded-xl border border-border bg-surface-raised/40 p-4 sm:grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)_auto]">
          <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="min-w-0 text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" aria-label="Select vehicle image" />
          <input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={250} placeholder="Image description" className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-white placeholder:text-gray-600" />
          <span className="self-center text-xs text-gray-500">{file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB` : 'JPG, PNG or WebP; server enforces size limit'}</span>
          <button type="button" disabled={!file || upload.isPending} onClick={() => upload.mutate()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gold px-3 py-2 text-xs font-bold text-black disabled:opacity-50">
            <Upload size={14} /> Upload
          </button>
        </div>
      )}

      {!shownImages.length ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-gray-500">No {category} photos uploaded.</p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {shownImages.map((image, index) => (
            <ImageCard
              key={image.id}
              image={image}
              index={index}
              count={shownImages.length}
              canManage={canManageImages}
              onMove={(delta) => move(image.id, delta)}
              onDelete={() => {
                if (window.confirm('Delete this image from the gallery?')) remove.mutate(image.id);
              }}
              onSaveAlt={(value) => saveAlt.mutate({ imageId: image.id, value })}
            />
          ))}
        </div>
      )}

      {canManageImages && orderedIds && (
        <button type="button" onClick={() => saveOrder.mutate()} disabled={saveOrder.isPending} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-gold/30 px-3 py-2 text-xs font-semibold text-gold disabled:opacity-50">
          <Save size={14} /> Save image order
        </button>
      )}
    </div>
  );
}

function ImageCard({
  image,
  index,
  count,
  canManage,
  onMove,
  onDelete,
  onSaveAlt,
}: {
  image: VehicleImage;
  index: number;
  count: number;
  canManage: boolean;
  onMove: (delta: number) => void;
  onDelete: () => void;
  onSaveAlt: (value: string) => void;
}) {
  const [altText, setAltText] = useState(image.alt_text);
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-surface-raised/40">
      {/* External Cloudinary URL is validated by backend storage. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cloudinaryResized(image.secure_url, 640, 320)} alt={image.alt_text} loading="lazy" decoding="async" className="h-40 w-full object-cover" />
      <div className="space-y-2 p-3">
        <p className="truncate text-[11px] text-gray-500">{image.public_id}</p>
        {canManage && (
          <>
            <div className="flex gap-2">
              <input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={250} aria-label="Alternative text" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-white" />
              <button type="button" onClick={() => onSaveAlt(altText)} aria-label="Save alternative text" className="rounded-lg border border-border px-2 text-gray-300 hover:text-gold"><Save size={14} /></button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-500">Position {index + 1}</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move image up" className="rounded border border-border p-1.5 text-gray-300 disabled:opacity-30"><ArrowUp size={13} /></button>
                <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move image down" className="rounded border border-border p-1.5 text-gray-300 disabled:opacity-30"><ArrowDown size={13} /></button>
                <button type="button" onClick={onDelete} aria-label="Delete image" className="rounded border border-red-400/20 p-1.5 text-red-300"><Trash2 size={13} /></button>
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

export default function FleetManagementPage() {
  const client = useQueryClient();
  const role = useAuthStore((state) => state.user?.role);
  const canManage = role === 'admin' || role === 'sub_admin';
  const [showCreate, setShowCreate] = useState(false);
  const [newType, setNewType] = useState<VehicleTypeInput>(EMPTY_TYPE);
  const [editing, setEditing] = useState<VehicleTypeSummary | null>(null);
  const [editingMax, setEditingMax] = useState<Record<string, string>>({});
  const [imageTypeId, setImageTypeId] = useState<string | null>(null);
  const types = useQuery({ queryKey: ['admin-vehicle-types'], queryFn: listAdminVehicleTypes });
  const refresh = () => void client.invalidateQueries({ queryKey: ['admin-vehicle-types'] });

  const create = useMutation({
    mutationFn: createVehicleType,
    onSuccess: () => { toast.success('Vehicle type created'); setShowCreate(false); setNewType(EMPTY_TYPE); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const save = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<VehicleTypeInput> }) => updateVehicleType(id, input),
    onSuccess: () => { toast.success('Vehicle type updated'); setEditing(null); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const availability = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { maxQuantity?: number | null; isActive?: boolean } }) => updateVehicleAvailability(id, input),
    onSuccess: (vehicle) => {
      setEditingMax((current) => {
        const next = { ...current };
        delete next[vehicle.id];
        return next;
      });
      toast.success('Fleet availability updated');
      refresh();
    },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const remove = useMutation({
    mutationFn: deleteVehicleType,
    onSuccess: () => { toast.success('Vehicle type archived'); refresh(); },
    onError: (error) => toast.error(extractApiError(error)),
  });
  const sync = useMutation({
    mutationFn: syncStagedVehicleImages,
    onSuccess: (report) => {
      toast.success(`Staging sync finished: ${report.uploaded.length} uploaded, ${report.skipped.length} skipped, ${report.rejected.length} rejected`);
      refresh();
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  const field = (key: keyof VehicleTypeInput, value: string) => {
    const numeric = ['seatCapacity', 'sortOrder', 'maxQuantity'].includes(key);
    setNewType((current) => ({ ...current, [key]: numeric ? (value === '' ? null : Number(value)) : value }));
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Operations catalog</p>
          <h1 className="mt-2 text-3xl font-black text-white">Fleet management</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-400">Manage vehicle types, fleet limits, active availability and customer-facing gallery images.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <button type="button" onClick={() => sync.mutate()} disabled={sync.isPending} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-border px-3 py-2 text-sm font-semibold text-white transition-colors hover:border-gold/40 hover:text-gold disabled:opacity-50">
              <RefreshCw size={15} /> Sync staging
            </button>
          )}
          {canManage && (
            <button type="button" onClick={() => setShowCreate((value) => !value)} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-gold px-3 py-2 text-sm font-bold text-black transition-colors hover:bg-yellow-400">
              <Plus size={16} /> Add vehicle
            </button>
          )}
        </div>
      </section>

      {showCreate && (
        <form onSubmit={(event) => { event.preventDefault(); create.mutate(newType); }} className="grid gap-3 rounded-2xl border border-gold/20 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
          <h2 className="font-bold text-white sm:col-span-2 lg:col-span-4">Add vehicle type</h2>
          <input required minLength={2} maxLength={80} value={newType.name} onChange={(event) => field('name', event.target.value)} placeholder="Display name" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <input required pattern="[a-z0-9_]{2,40}" value={newType.slug} onChange={(event) => field('slug', event.target.value)} placeholder="slug (e.g. bus_hiace)" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <input required {...wholeNumberInput} maxLength={3} value={newType.seatCapacity ?? ''} onChange={(event) => field('seatCapacity', digitsOnly(event.target.value))} aria-label="Seat capacity" placeholder="Seats" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <input required pattern="[a-z0-9-]{2,40}" value={newType.imageFolder} onChange={(event) => field('imageFolder', event.target.value)} placeholder="image folder" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <input maxLength={500} value={newType.description} onChange={(event) => field('description', event.target.value)} placeholder="Description" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white sm:col-span-2" />
          <input {...wholeNumberInput} maxLength={5} value={newType.maxQuantity ?? ''} onChange={(event) => field('maxQuantity', digitsOnly(event.target.value))} placeholder="Fleet limit (blank = unlimited)" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <input {...wholeNumberInput} maxLength={4} value={newType.sortOrder ?? ''} onChange={(event) => field('sortOrder', digitsOnly(event.target.value))} aria-label="Sort order" placeholder="Sort order" className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={create.isPending} className="rounded-lg bg-gold px-4 py-2 text-sm font-bold text-black disabled:opacity-50">Create type</button>
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-border px-4 py-2 text-sm text-gray-300">Close</button>
          </div>
        </form>
      )}

      {types.isPending ? (
        <FleetSkeleton />
      ) : types.isError ? (
        <div className="rounded-2xl border border-red-400/20 bg-surface p-8 text-center">
          <p className="font-semibold text-white">Fleet catalog couldn&apos;t be loaded</p>
          <p className="mt-2 text-sm text-gray-400">{extractApiError(types.error)}</p>
          <button type="button" onClick={() => void types.refetch()} className="mt-4 inline-flex items-center gap-2 text-sm text-gold"><RefreshCw size={14} /> Retry</button>
        </div>
      ) : !types.data.length ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center text-sm text-gray-500">No active fleet records found.</div>
      ) : (
        <div className="space-y-4">
          {types.data.map((vehicle) => {
            const limitValue = editingMax[vehicle.id] ?? (vehicle.maxQuantity === null ? '' : String(vehicle.maxQuantity));
            const invalidLimit = limitValue !== '' && Number(limitValue) > 10000;
            return (
            <article key={vehicle.id} className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
              {editing?.id === vehicle.id ? (
                <form onSubmit={(event) => { event.preventDefault(); save.mutate({ id: vehicle.id, input: { name: editing.name, description: editing.description, seatCapacity: editing.seatCapacity, imageFolder: editing.imageFolder, sortOrder: editing.sortOrder } }); }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} required className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" aria-label="Vehicle name" />
                  <input value={editing.slug} disabled className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-gray-500" aria-label="Vehicle slug" />
                  <input {...wholeNumberInput} maxLength={3} value={editing.seatCapacity} onChange={(event) => setEditing({ ...editing, seatCapacity: Number(digitsOnly(event.target.value)) })} className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" aria-label="Seat capacity" />
                  <input value={editing.imageFolder} onChange={(event) => setEditing({ ...editing, imageFolder: event.target.value })} className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" aria-label="Image folder" />
                  <textarea value={editing.description} maxLength={500} onChange={(event) => setEditing({ ...editing, description: event.target.value })} className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white sm:col-span-2" aria-label="Description" />
                  <input {...wholeNumberInput} maxLength={4} value={editing.sortOrder} onChange={(event) => setEditing({ ...editing, sortOrder: Number(digitsOnly(event.target.value)) })} className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-white" aria-label="Sort order" />
                  <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
                    <button type="submit" disabled={save.isPending} className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-bold text-black"><Save size={14} /> Save details</button>
                    <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-border px-4 py-2 text-sm text-gray-300">Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 gap-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold"><PackageOpen size={24} /></div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-white">{vehicle.name}</h2>
                          <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${vehicle.isActive ? 'bg-emerald-400/10 text-emerald-300' : 'bg-gray-400/10 text-gray-400'}`}>{vehicle.isActive ? 'Active' : 'Inactive'}</span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{vehicle.slug} · {vehicle.seatCapacity} seats · {vehicle.maxQuantity === null ? 'Unlimited fleet' : `${vehicle.maxQuantity} vehicles / day`}</p>
                        <p className="mt-2 text-sm text-gray-400">{vehicle.description}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canManage && (
                        <>
                          <button type="button" onClick={() => setEditing(vehicle)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white">Edit details</button>
                          <button type="button" onClick={() => { if (window.confirm(`Archive ${vehicle.name}? Upcoming reservations may prevent this.`)) remove.mutate(vehicle.id); }} className="rounded-lg border border-red-400/20 px-3 py-2 text-xs font-semibold text-red-200">Archive</button>
                        </>
                      )}
                      <button type="button" onClick={() => setImageTypeId((current) => current === vehicle.id ? null : vehicle.id)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-white">
                        <ImagePlus size={14} className="mr-1 inline" /> {imageTypeId === vehicle.id ? 'Hide photos' : 'Manage photos'}
                      </button>
                    </div>
                  </div>
                  <div className="mt-5 grid gap-3 rounded-xl border border-border bg-surface-raised/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
                    <label className="text-xs font-semibold text-gray-400">
                      Maximum fleet per day <span className="font-normal text-gray-600">(blank = unlimited)</span>
                      <input {...wholeNumberInput} maxLength={5} placeholder="e.g. 4" value={limitValue} onChange={(event) => setEditingMax((current) => ({ ...current, [vehicle.id]: digitsOnly(event.target.value) }))} aria-label={`${vehicle.name} fleet limit`} className="mt-2 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white placeholder:text-gray-600 sm:max-w-64" />
                    </label>
                    <button type="button" onClick={() => availability.mutate({ id: vehicle.id, input: { maxQuantity: limitValue === '' ? null : Number(limitValue) } })} disabled={availability.isPending || invalidLimit} className="inline-flex items-center justify-center gap-2 rounded-lg border border-gold/30 px-3 py-2 text-xs font-semibold text-gold disabled:opacity-50">
                      <Save size={13} /> Save limit
                    </button>
                    <button type="button" onClick={() => availability.mutate({ id: vehicle.id, input: { isActive: !vehicle.isActive } })} disabled={availability.isPending} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-gray-200">
                      {vehicle.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                  {imageTypeId === vehicle.id && <ImageGallery key={vehicle.id} vehicle={vehicle} refresh={refresh} />}
                </>
              )}
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Placeholder vehicle cards shaped like the loaded ones: icon, name and pill, a
 *  meta line, a description, action buttons, then the fleet-limit panel. */
function FleetSkeleton() {
  return (
    <div role="status" aria-label="Loading fleet" className="space-y-4">
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 gap-4">
              <Skeleton className="h-14 w-14 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Skeleton variant="text" className="h-5 w-40" />
                  <Skeleton className="h-5 w-12 rounded-full" />
                </div>
                <Skeleton variant="text" className="h-3 w-48" />
                <Skeleton variant="text" className="w-3/4 max-w-md" />
              </div>
            </div>
            <div className="flex gap-2">
              {['w-24', 'w-20', 'w-32'].map((width) => <Skeleton key={width} className={`h-9 ${width} rounded-lg`} />)}
            </div>
          </div>
          <div className="mt-5 grid gap-3 rounded-xl border border-border bg-surface-raised/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
            <div className="space-y-2">
              <Skeleton variant="text" className="h-3 w-52" />
              <Skeleton className="h-10 w-full rounded-lg sm:max-w-64" />
            </div>
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
