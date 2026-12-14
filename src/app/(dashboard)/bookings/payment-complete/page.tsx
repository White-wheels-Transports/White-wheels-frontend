'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';
import { listBookingPayments, verifyPayment } from '@/lib/api/payments';

/**
 * Where Paystack / Monnify send the customer after checkout
 * (backend PAYMENT_CALLBACK_URL = <frontend>/bookings/payment-complete).
 * The backend appends ?booking=<id>; Paystack adds &reference=..., Monnify
 * &paymentReference=.... The redirect itself proves nothing, so we ask the API
 * to verify with the provider, then show the booking.
 */
function PaymentComplete() {
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const bookingId = params.get('booking');

  useEffect(() => {
    if (started.current || !bookingId) return;
    started.current = true;

    void (async () => {
      try {
        let paid = false;
        let reference = params.get('reference') ?? params.get('paymentReference');
        if (!reference) {
          // No reference in the URL: check the newest pending attempt instead.
          const { payments } = await listBookingPayments(bookingId);
          reference =
            [...payments].reverse().find((p) => p.status === 'pending')?.reference ?? null;
        }
        if (reference) {
          const { payment } = await verifyPayment(reference);
          paid = payment.status === 'success';
          if (paid) toast.success('Payment received. Opening your chat with our team…');
          else if (payment.status === 'pending') toast('Payment is still processing. We will update your booking.');
          else toast.error('Payment was not completed');
        }
        await client.invalidateQueries({ queryKey: ['bookings'] });
        // Paid: land on the booking with its chat opening (the team takes it from here).
        router.replace(`/bookings/${bookingId}${paid ? '?chat=1' : ''}`);
      } catch (err) {
        setError(extractApiError(err));
      }
    })();
  }, [bookingId, params, client, router]);

  if (!bookingId || error) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface px-6 py-14 text-center">
        <ShieldAlert size={28} className="mx-auto text-orange-300" />
        <h1 className="mt-4 text-xl font-bold text-white">We couldn&apos;t confirm your payment yet</h1>
        <p className="mt-2 text-sm text-gray-400">
          {error ?? 'This link is missing its booking.'} If you were charged, your booking updates automatically once the provider confirms it.
        </p>
        <Link
          href={bookingId ? `/bookings/${bookingId}` : '/bookings'}
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-gold"
        >
          <ArrowLeft size={15} /> {bookingId ? 'Back to booking' : 'My bookings'}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center rounded-2xl border border-border bg-surface px-6 py-14 text-center">
      <span className="ww-track" aria-hidden="true" />
      <h1 className="mt-6 text-xl font-bold text-white">Confirming your payment…</h1>
      <p className="mt-2 text-sm text-gray-400">Checking with the payment provider. This takes a few seconds.</p>
    </div>
  );
}

export default function PaymentCompletePage() {
  return (
    <Suspense fallback={null}>
      <PaymentComplete />
    </Suspense>
  );
}
