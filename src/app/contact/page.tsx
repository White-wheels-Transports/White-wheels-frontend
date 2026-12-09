'use client';

import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { ArrowLeft, Mail, MapPin, Phone, Clock } from 'lucide-react';
import { WhiteWheelsLogo } from '@/components/brand/WhiteWheelsLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default function ContactPage() {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    topic: 'group_booking',
    message: '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      toast.error('Please fill in your name, email, and message.');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      toast.success('Message received. Our Southwest Nigeria dispatch desk will reply shortly.');
      setForm({ name: '', email: '', phone: '', topic: 'group_booking', message: '' });
    }, 600);
  };

  return (
    <div className="min-h-screen bg-background text-white">
      <header className="border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Link href="/" className="focus:outline-none">
            <WhiteWheelsLogo
              className="h-9 w-9"
              showWordmark
              wordmarkClassName="text-xl font-bold tracking-tight text-white"
            />
          </Link>

          <div className="flex items-center gap-5">
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-gray-300 transition-colors duration-200 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to home</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-16 sm:py-24 lg:px-10">
        <div className="grid gap-16 lg:grid-cols-12">
          {/* Left: Operations Desk Info */}
          <div className="space-y-10 lg:col-span-5">
            <div className="space-y-4">
              <h1 className="font-display text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
                Speak with our dispatch team
              </h1>
              <p className="text-base leading-relaxed text-gray-300">
                Planning a corporate charter, multi-day group trip, or recurring parcel
                dispatch across Southwest Nigeria? Reach our operations desk directly.
              </p>
            </div>

            <div className="divide-y divide-border border-y border-border">
              <div className="flex items-start gap-4 py-5">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Operating corridor</p>
                  <p className="mt-1 text-sm text-gray-400">
                    Lagos, Ogun, Oyo, Osun, Ondo, and Ekiti hubs with nationwide destinations.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 py-5">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Dispatch hotline</p>
                  <p className="mt-1 text-sm tabular-nums text-gray-400">
                    +234 800 WHITE WHEELS
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 py-5">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Email support</p>
                  <p className="mt-1 text-sm text-gray-400">
                    support@whitewheels.ng
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 py-5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Operations hours</p>
                  <p className="mt-1 text-sm text-gray-400">
                    Daily dispatch support from 6:00 AM to 10:00 PM WAT.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Contact Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-2xl border border-border bg-surface p-6 sm:p-10"
            >
              <h2 className="font-display text-2xl font-semibold text-white">
                Send a message
              </h2>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className="text-sm font-medium text-white">
                    Full name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Adaeze Okafor"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className="text-sm font-medium text-white">
                    Email address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-gold focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="text-sm font-medium text-white">
                    Phone number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+234 801 234 5678"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-topic" className="text-sm font-medium text-white">
                    Topic
                  </label>
                  <select
                    id="contact-topic"
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-white focus:border-gold focus:outline-none"
                  >
                    <option value="group_booking">Group ride or charter</option>
                    <option value="courier">Courier and parcel delivery</option>
                    <option value="corporate">Corporate fleet partnership</option>
                    <option value="support">Booking support or dispute</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-message" className="text-sm font-medium text-white">
                  How can we help?
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Share your travel dates, group size, route, or question..."
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-gold focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gold px-6 py-4 text-base font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d] disabled:opacity-60"
              >
                {submitting ? 'Sending message...' : 'Send message'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
