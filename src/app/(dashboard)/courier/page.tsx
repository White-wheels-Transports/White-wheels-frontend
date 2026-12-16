'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, ChevronRight, Clock3, CreditCard, Mail, MapPin, MessageCircle, Package, Receipt, Send, ShieldCheck, Truck } from 'lucide-react';
import { BookingStatusPill } from '@/components/ui/BookingStatusPill';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { extractApiError } from '@/lib/api/client';
import {
  createCourierRequest,
  listCourierRequests,
  toE164,
  type CourierRequest,
} from '@/lib/api/courier';
import { PARCEL_SIZE_LABEL, type ParcelSize } from '@/types/booking';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import { dateKey } from '@/components/ui/calendar';
import { formatCurrency, formatDateTime } from '@/lib/utils';

/** Where a request stands, as a pill, and the one thing the customer can do next. */
function RequestState({ request }: { request: CourierRequest }) {
  const pay = request.payment;
  if (request.status === 'cancelled') return <BookingStatusPill status="cancelled" />;
  if (!pay) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-blue-400/30 bg-blue-400/10 px-2.5 py-0.5 text-xs font-semibold text-blue-300">
        <Clock3 size={12} /> Being priced
      </span>
    );
  }
  return <BookingStatusPill status={pay.status} courier />;
}

function RequestAction({ request }: { request: CourierRequest }) {
  const pay = request.payment;
  if (request.status === 'cancelled') return null;
  if (!pay) return <p className="text-right text-xs text-gray-500">The price shows here once it&apos;s ready.</p>;
  if (pay.status === 'pending_payment' || pay.status === 'partially_paid') {
    return (
      <Link
        href={`/bookings/${pay.bookingId}`}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-sm font-bold text-black transition-transform active:scale-[0.98]"
      >
        <CreditCard size={15} /> Pay {formatCurrency((pay.totalKobo - pay.paidKobo) / 100)}
      </Link>
    );
  }
  return (
    <Link href={`/bookings/${pay.bookingId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-gold hover:underline">
      View details <ChevronRight size={15} />
    </Link>
  );
}

const SIZES: { id: ParcelSize; label: string; desc: string; icon: typeof Mail }[] = [
  { id: 'small', label: 'Small', desc: 'Envelopes, keys, documents', icon: Mail },
  { id: 'medium', label: 'Medium', desc: 'Shoebox, small electronics', icon: Package },
  { id: 'large', label: 'Large', desc: 'A box up to 15 kg', icon: Boxes },
];

function StepHeading({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-xs font-bold text-gold">{n}</span>
      <div>
        <h3 className="font-semibold text-white">{title}</h3>
        <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
      </div>
    </div>
  );
}

const EMPTY_FORM = { pickup: '', dropoff: '', recipientName: '', recipientPhone: '', description: '', pickupAt: '' };

type FormErrors = Partial<Record<keyof typeof EMPTY_FORM, string>>;

/** Same minimums as the API, so users see problems before submitting. */
function validate(form: typeof EMPTY_FORM): FormErrors {
  const errors: FormErrors = {};
  if (form.pickup.trim().length < 5) errors.pickup = 'Enter the full pickup address';
  if (form.dropoff.trim().length < 5) errors.dropoff = 'Enter the full delivery address';
  if (form.recipientName.trim().length < 2) errors.recipientName = "Enter the recipient's name";
  if (!toE164(form.recipientPhone)) errors.recipientPhone = 'Enter a valid number, e.g. 0801 234 5678';
  if (form.description.trim().length < 3) errors.description = "Tell us what you're sending";
  if (!form.pickupAt) errors.pickupAt = 'Choose when we should collect it';
  else if (new Date(form.pickupAt).getTime() <= Date.now()) errors.pickupAt = 'Choose a time in the future';
  return errors;
}

export default function CourierPage() {
  const queryClient = useQueryClient();
  const [size, setSize] = useState<ParcelSize>('small');
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});

  const requests = useQuery({ queryKey: ['courier-requests'], queryFn: listCourierRequests });

  const submit = useMutation({
    mutationFn: createCourierRequest,
    onSuccess: () => {
      toast.success("Request received. We'll price it shortly, then you can pay here.");
      setForm(EMPTY_FORM);
      setSize('small');
      void queryClient.invalidateQueries({ queryKey: ['courier-requests'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error('Please check the highlighted fields');
      return;
    }
    submit.mutate({
      pickupAddress: form.pickup.trim(),
      dropoffAddress: form.dropoff.trim(),
      goodsDescription: form.description.trim(),
      sizeCategory: size,
      recipientName: form.recipientName.trim(),
      recipientPhone: toE164(form.recipientPhone)!,
      pickupAt: new Date(form.pickupAt).toISOString(),
    });
  };

  const setValue = (key: keyof typeof EMPTY_FORM, value: string) => {
    setForm({ ...form, [key]: value });
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };
  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) => setValue(key, e.target.value);
  const now = new Date();
  const earliest = `${dateKey(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const items = requests.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Courier</p>
        <h1 className="mt-2 text-3xl font-black text-white">Send a parcel</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
          Door-to-door delivery of documents and parcels. Tell us what you&apos;re sending, we price it, and you pay here.
        </p>
        <ol className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { icon: Send, text: 'Send us the details' },
            { icon: Receipt, text: 'Our team sets the price' },
            { icon: CreditCard, text: 'Pay securely here' },
            { icon: Truck, text: 'We pick it up and deliver' },
          ].map(({ icon: Icon, text }, i) => (
            <li key={text} className="flex flex-col items-start gap-2 rounded-xl sm:flex-row sm:items-center sm:gap-3 border border-border bg-surface-raised px-3 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/10 text-gold"><Icon size={16} /></span>
              <span className="text-xs leading-5 text-gray-300"><span className="font-semibold text-white">{i + 1}.</span> {text}</span>
            </li>
          ))}
        </ol>
      </section>

      {requests.isPending && (
        <section role="status" aria-label="Loading your parcels" className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-surface-raised" />
            <div className="space-y-2">
              <div className="h-4 w-28 animate-pulse rounded bg-surface-raised" />
              <div className="h-2.5 w-16 animate-pulse rounded bg-surface-raised/70" />
            </div>
          </div>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {[0, 1].map((i) => (
              <li key={i} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-surface-raised" />
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-surface-raised" />
                  </div>
                  <div className="h-6 w-20 animate-pulse rounded-full bg-surface-raised" />
                </div>
                <div className="h-2.5 w-4/5 animate-pulse rounded bg-surface-raised/70" />
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <div className="h-3.5 w-20 animate-pulse rounded bg-surface-raised" />
                  <div className="h-8 w-24 animate-pulse rounded-lg bg-surface-raised" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {items.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><Package size={18} /></span>
            <div>
              <h2 className="font-bold text-white">Your parcels</h2>
              <p className="mt-0.5 text-xs text-gray-500">{items.length} request{items.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {items.map((r) => (
              <li key={r.id} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5 text-sm">
                    <p className="flex items-start gap-2 text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-emerald-400" /><span className="break-words">{r.pickupAddress}</span></p>
                    <p className="flex items-start gap-2 text-white"><MapPin size={15} className="mt-0.5 shrink-0 text-gold" /><span className="break-words">{r.dropoffAddress}</span></p>
                  </div>
                  <RequestState request={r} />
                </div>
                <p className="text-xs leading-5 text-gray-500">
                  {r.goodsDescription} · {PARCEL_SIZE_LABEL[r.sizeCategory] ?? r.sizeCategory} · to {r.recipientName}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-gray-400">
                  <Clock3 size={13} className="text-gold" /> Pickup {formatDateTime(r.pickupAt, 'time not set')}
                </p>
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
                  <span className="whitespace-nowrap text-sm font-semibold text-white">{r.payment ? formatCurrency(r.payment.totalKobo / 100) : 'Price to come'}</span>
                  <RequestAction request={r} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {requests.isError && (
        <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-sm text-red-200">Couldn&apos;t load your parcel requests right now.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <form onSubmit={handleSubmit} noValidate className="space-y-6 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold"><Send size={18} /></span>
            <div>
              <h2 className="font-bold text-white">New parcel request</h2>
              <p className="mt-0.5 text-xs text-gray-500">Free to submit. You only pay once you accept our price.</p>
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <StepHeading n={1} title="Where and when?" hint="Full addresses help the driver find you." />
            <Input label="Pickup address *" placeholder="e.g. 14 Adeola Odeku St, Victoria Island, Lagos"
              value={form.pickup} onChange={set('pickup')} error={errors.pickup} />
            <Input label="Delivery address *" placeholder="e.g. Bodija, Ibadan, Oyo State"
              value={form.dropoff} onChange={set('dropoff')} error={errors.dropoff} />
            <div>
              <DateTimePicker label="Pickup date and time *" value={form.pickupAt || null} minValue={earliest}
                onChange={(value) => setValue('pickupAt', value ?? '')} />
              {errors.pickupAt && <p role="alert" className="mt-1.5 text-xs text-red-400">{errors.pickupAt}</p>}
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <StepHeading n={2} title="Who receives it?" hint="The driver may call this number on delivery." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Recipient's name *" placeholder="Full name"
                value={form.recipientName} onChange={set('recipientName')} error={errors.recipientName} />
              <Input label="Recipient's phone *" placeholder="0801 234 5678" inputMode="tel"
                value={form.recipientPhone} onChange={set('recipientPhone')} error={errors.recipientPhone} />
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <StepHeading n={3} title="What are you sending?" hint="Pick the closest size; we confirm it at pickup." />
            <Input label="Contents and instructions *" placeholder="e.g. Legal documents, handle with care"
              value={form.description} onChange={set('description')} error={errors.description} />
            <div role="radiogroup" aria-label="Parcel size" className="grid gap-3 sm:grid-cols-3">
              {SIZES.map(({ id, label, desc, icon: Icon }) => (
                <button
                  type="button"
                  role="radio"
                  key={id}
                  onClick={() => setSize(id)}
                  aria-checked={size === id}
                  className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors sm:flex-col sm:items-start ${
                    size === id
                      ? 'border-gold bg-gold/10 text-white'
                      : 'border-border bg-surface-raised text-gray-300 hover:border-gray-600'
                  }`}
                >
                  <Icon size={20} className={size === id ? 'text-gold' : 'text-gray-500'} />
                  <span>
                    <span className="block font-semibold">{label}</span>
                    <span className="mt-0.5 block text-xs text-gray-500">{desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" size="lg" fullWidth isLoading={submit.isPending}>
            Request a price
          </Button>
        </form>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <div className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="font-semibold text-white">Good to know</h3>
            <ul className="mt-3 space-y-3 text-xs leading-5 text-gray-400">
              <li className="flex gap-2"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-gold" /> Each parcel gets its own courier order under My bookings. Pay in full or half, with a receipt for every payment.</li>
              <li className="flex gap-2"><MessageCircle size={15} className="mt-0.5 shrink-0 text-gold" /> Questions? Use the chat button; our team replies there.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-gold/25 bg-gold/5 p-5">
            <h3 className="font-semibold text-white">Moving a lot at once?</h3>
            <p className="mt-2 text-xs leading-5 text-gray-400">
              For bulky or inter-state loads, book a whole Toyota Hiace or Coaster instead.
            </p>
            <Link href="/bookings/new" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-gold hover:underline">
              Book a vehicle <ChevronRight size={15} />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
