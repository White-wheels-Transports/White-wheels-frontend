'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X, ArrowRight } from 'lucide-react';
import { WhiteWheelsLogo } from '@/components/brand/WhiteWheelsLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { CabinHeroStage } from '@/components/landing/CabinHeroStage';
import { FleetShowroomReal } from '@/components/landing/FleetShowroomReal';
import { useAuthStore } from '@/store/auth';

const ESCROW_STAGES = [
  {
    id: 'escrow',
    label: 'Funds held in escrow',
    title: 'Payment stays protected before pickup',
    detail:
      'Your full courier fare is captured into escrow when you book. Neither rider nor sender can trigger an unearned payout or refund.',
  },
  {
    id: 'code',
    label: 'Private delivery code',
    title: 'Recipient confirms handoff in person',
    detail:
      'A confidential code is generated at booking and shown only to you. Entering the code at drop-off marks delivery complete and releases rider funds.',
  },
  {
    id: 'evidence',
    label: 'GPS and photo fallback',
    title: 'Verified resolution if a dispute arises',
    detail:
      'If a code is withheld, the rider submits a timestamped drop-off photo and arrival GPS log. Undisputed deliveries auto-release after two hours.',
  },
] as const;

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeEscrowStage, setActiveEscrowStage] = useState<string>('escrow');
  const { isAuthenticated } = useAuthStore();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const currentEscrow =
    ESCROW_STAGES.find((s) => s.id === activeEscrowStage) ?? ESCROW_STAGES[0];

  // Over the hero the header follows the hero's theme treatment (navy ink on the
  // light daylight drive, pearl on the night drive); once scrolled it uses the
  // regular theme foreground.
  const navTextClass = scrolled
    ? 'text-gray-300 hover:text-white'
    : 'text-[#E2E8F0] hover:text-white';

  return (
    <div className="min-h-screen bg-background text-white">
      {/* Single-line navigation floating cleanly from y = 0 */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
          scrolled
            ? 'border-b border-border bg-background/95 backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Link href="/" className="focus:outline-none">
            <WhiteWheelsLogo
              className="h-9 w-9"
              showWordmark
              wordmarkClassName={`text-xl font-bold tracking-tight ${
                scrolled ? 'text-white' : 'text-[#F8FAFC]'
              }`}
            />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
            <a
              href="#fleet"
              className={`text-sm font-medium transition-colors duration-200 ${navTextClass}`}
            >
              Fleet showroom
            </a>
            <a
              href="#journeys"
              className={`text-sm font-medium transition-colors duration-200 ${navTextClass}`}
            >
              Group rides
            </a>
            <a
              href="#courier"
              className={`text-sm font-medium transition-colors duration-200 ${navTextClass}`}
            >
              Escrow courier
            </a>
            <Link
              href="/contact"
              className={`text-sm font-medium transition-colors duration-200 ${navTextClass}`}
            >
              Contact
            </Link>
          </nav>

          <div className="hidden items-center gap-5 md:flex">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d]"
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={`text-sm font-medium transition-colors duration-200 ${navTextClass}`}
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d]"
                >
                  Book a ride
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 md:hidden">
            <ThemeToggle />
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center rounded-lg p-2 transition-colors duration-200 ${
                scrolled ? 'text-white' : 'text-[#F8FAFC]'
              }`}
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer (theme-aware) */}
        {mobileMenuOpen && (
          <div className="border-b border-border bg-surface px-6 py-6 md:hidden">
            <nav className="flex flex-col gap-5">
              <a
                href="#fleet"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-white"
              >
                Fleet showroom
              </a>
              <a
                href="#journeys"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-white"
              >
                Group rides
              </a>
              <a
                href="#courier"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-white"
              >
                Escrow courier
              </a>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-white"
              >
                Contact
              </Link>
              <div className="flex flex-col gap-3 border-t border-border pt-5">
                <Link
                  href={isAuthenticated ? '/dashboard' : '/signup'}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg bg-gold px-5 py-3 text-center text-base font-semibold text-[#0B1220]"
                >
                  {isAuthenticated ? 'Open dashboard' : 'Book a ride'}
                </Link>
                {!isAuthenticated && (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-center text-base font-medium text-gray-300"
                  >
                    Sign in
                  </Link>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* =========================================================
          HERO: FULL-BLEED PHOTOREALISTIC IN-VEHICLE COCKPIT (y = 0)
         ========================================================= */}
      <section className="relative flex min-h-[100dvh] w-full flex-col justify-end overflow-hidden pb-36 pt-28 sm:pb-48 dark:pb-16 sm:dark:pb-24">
        <CabinHeroStage />

        <div className="pointer-events-none relative z-10 mx-auto w-full max-w-7xl px-6 lg:px-10">
          {/* Copy sits straight on the footage in both themes: light text over the
              drive, with a soft shadow for contrast on bright headlights. */}
          <div className="max-w-4xl space-y-6 [text-shadow:0_2px_16px_rgba(2,6,23,0.45)]">
            <h1 className="font-display text-[clamp(3rem,7.2vw,6.25rem)] font-bold leading-[0.94] tracking-[-0.04em] text-[#F8FAFC]">
              Step inside. Ride together.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#E2E8F0] sm:text-lg">
              Private company-owned vehicles for group travel and escrow-protected parcel
              delivery across Southwest Nigeria.
            </p>

            <div className="pointer-events-auto pt-2">
              <Link
                href={isAuthenticated ? '/bookings/new' : '/signup'}
                className="inline-flex items-center gap-3 rounded-xl bg-gold px-7 py-4 text-base font-semibold text-[#0B1220] [text-shadow:none] transition-colors duration-200 hover:bg-[#ffbe3d]"
              >
                <span>Book your vehicle</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          SECTION 2: REAL FLEET SHOWROOM & CABIN SEAT CONFIGURATOR
         ========================================================= */}
      <section id="fleet" className="bg-background py-24 sm:py-32 dark:border-t dark:border-border">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="mb-14 max-w-2xl space-y-4">
            <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
              Choose your vehicle and step inside
            </h2>
            <p className="text-base leading-relaxed text-gray-300">
              Preview our real Toyota Camry sedans, Hiace minibuses, Coaster coaches, and
              courier bikes, then slide your passenger count to see your cabin layout live.
            </p>
          </div>

          <FleetShowroomReal />
        </div>
      </section>

      {/* =========================================================
          SECTION 3: GROUP TRAVEL & PAYMENT ARCHITECTURE
         ========================================================= */}
      <section id="journeys" className="border-t border-border bg-surface py-24 sm:py-32">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid gap-16 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                Built for group organizers, not chaotic ride-hailing
              </h2>
              <p className="text-base leading-relaxed text-gray-300">
                One organizer creates the trip, adds passengers up to the vehicle capacity, and
                chooses a one-way drop or a multi-day round trip anywhere in Nigeria from our
                Southwest hubs.
              </p>
            </div>

            <div className="divide-y divide-border lg:col-span-7">
              <div className="pb-8">
                <h3 className="font-display text-xl font-semibold text-white">
                  Dedicated company-owned fleet
                </h3>
                <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-gray-300">
                  Every vehicle is maintained and dispatched directly by White Wheels rather
                  than an unvetted driver marketplace. Your vehicle size locks to your exact
                  passenger count.
                </p>
              </div>

              <div className="py-8">
                <h3 className="font-display text-xl font-semibold text-white">
                  Clear one-way and round-trip payment terms
                </h3>
                <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-gray-300">
                  One-way trips settle in full before boarding. Multi-day round trips split
                  cleanly into 50% upfront before pickup and 50% after pickup.
                </p>
              </div>

              <div className="pt-8">
                <h3 className="font-display text-xl font-semibold text-white">
                  Redundant Nigerian payment gateways
                </h3>
                <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-gray-300">
                  Checkout runs across Flutterwave, Monnify, and Paystack in parallel so bank
                  downtime never delays your departure.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          SECTION 4: ESCROW-PROTECTED COURIER WORKFLOW
         ========================================================= */}
      <section id="courier" className="border-t border-border bg-background py-24 sm:py-32">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid gap-14 lg:grid-cols-12 lg:items-start">
            <div className="space-y-6 lg:col-span-5">
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                Send parcels with built-in escrow protection
              </h2>
              <p className="text-base leading-relaxed text-gray-300">
                Riders meet you at your home or office for both pickup and handoff, with every
                naira protected until confirmed delivery.
              </p>

              <div className="pt-2">
                <Link
                  href={isAuthenticated ? '/courier' : '/signup'}
                  className="inline-flex items-center gap-3 rounded-xl bg-gold px-6 py-3.5 text-base font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d]"
                >
                  <span>Schedule a courier pickup</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Interactive Segmented Escrow Explorer */}
            <div className="space-y-8 lg:col-span-7">
              <div
                role="tablist"
                aria-label="Escrow protection stages"
                className="flex flex-wrap border-b border-border"
              >
                {ESCROW_STAGES.map((stage) => {
                  const selected = stage.id === activeEscrowStage;
                  return (
                    <button
                      key={stage.id}
                      role="tab"
                      aria-selected={selected}
                      type="button"
                      onClick={() => setActiveEscrowStage(stage.id)}
                      className={`-mb-px border-b-2 px-4 py-3.5 text-sm font-medium transition-colors duration-200 ${
                        selected
                          ? 'border-gold text-gold'
                          : 'border-transparent text-gray-400 hover:text-white'
                      }`}
                    >
                      {stage.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 py-2">
                <h3 className="font-display text-2xl font-semibold text-white">
                  {currentEscrow.title}
                </h3>
                <p className="max-w-[65ch] text-base leading-relaxed text-gray-300">
                  {currentEscrow.detail}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          CLOSING HORIZON BAND
         ========================================================= */}
      <section className="border-t border-border bg-surface py-24 sm:py-32">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
                Take your seat across Southwest Nigeria
              </h2>
              <p className="text-base leading-relaxed text-gray-300">
                Create an account in under a minute to organize your next group departure or
                protected courier dispatch.
              </p>
            </div>

            <Link
              href={isAuthenticated ? '/bookings/new' : '/signup'}
              className="inline-flex shrink-0 items-center gap-3 rounded-xl bg-gold px-7 py-4 text-base font-semibold text-[#0B1220] transition-colors duration-200 hover:bg-[#ffbe3d]"
            >
              <span>Get started now</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Theme-Aware Footer */}
      <footer className="border-t border-border bg-background py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center lg:px-10">
          <WhiteWheelsLogo
            className="h-8 w-8"
            showWordmark
            wordmarkClassName="text-lg font-bold text-white"
          />
          <div className="flex flex-wrap items-center gap-6 text-sm text-gray-400">
            <a href="#fleet" className="transition-colors duration-200 hover:text-white">
              Fleet
            </a>
            <Link href="/contact" className="transition-colors duration-200 hover:text-white">
              Contact
            </Link>
            <span>© 2026 White Wheels (Transports). Southwest Nigeria fleet operations.</span>
          </div>
        </div>
        {/* CC BY 4.0 requires crediting the 3D model authors (see public/models/fleet/CREDITS.md) */}
        <p className="mx-auto mt-6 max-w-7xl px-6 text-xs leading-relaxed text-gray-500 lg:px-10">
          3D fleet models, restyled in White Wheels livery, adapted from Sketchfab under{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            CC BY 4.0
          </a>
          :{' '}
          <a href="https://sketchfab.com/3d-models/236a5a6e2fa6420fbdf641f4800cd544" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            Toyota Camry 2020
          </a>{' '}
          by ItsDiyor,{' '}
          <a href="https://sketchfab.com/3d-models/cddcf39773b84b62ac5f247d18eadda2" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            Toyota Hiace L2H3 GLX 2020
          </a>{' '}
          by aeroux,{' '}
          <a href="https://sketchfab.com/3d-models/b59e858adf6944ecba44bd4ce88acfa5" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            Toyota Coaster 2017
          </a>{' '}
          by Emmetv96,{' '}
          <a href="https://sketchfab.com/3d-models/4aabf2a85abd43f98fc4e5f2a5ae62f1" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
            delivery motorbike
          </a>{' '}
          by caitlin_pillay.
        </p>
      </footer>
    </div>
  );
}
