'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Car, Users, Package, Shield, Clock, MapPin, ChevronRight, Menu, X } from 'lucide-react';
import { ROUTES } from '@/lib/constants';
import { usePlatformStats } from '@/hooks/usePlatformStats';
import { FleetShowcase } from '@/components/landing/FleetShowcase';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';

/* ─── Road Lines ────────────────────────────────────────────── */
function RoadLines() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Road surface */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-64 h-full"
        style={{ background: 'linear-gradient(to top, rgba(255,170,0,0.03), transparent)' }} />
      {/* Dashed centre line. Centred with left/marginLeft, not a translate class:
          Framer Motion owns `transform` while animating y and would drop -translate-x-1/2. */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <motion.div
          key={i}
          className="absolute w-1 rounded-full"
          style={{ height: 80, background: '#FFAA00', top: -80 + i * 160, left: '50%', marginLeft: -2 }}
          animate={{ y: ['0vh', '110vh'] }}
          transition={{ duration: 2.4, delay: i * 0.4, repeat: Infinity, ease: 'linear' }}
        />
      ))}
      {/* Side lines */}
      {[-160, 160].map((x) => (
        [0, 1, 2].map((i) => (
          <motion.div
            key={`${x}-${i}`}
            className="absolute w-px rounded-full opacity-20"
            style={{ height: 120, background: '#FFAA00', left: `calc(50% + ${x}px)`, top: -120 + i * 220 }}
            animate={{ y: ['0vh', '110vh'] }}
            transition={{ duration: 3.2, delay: i * 0.7, repeat: Infinity, ease: 'linear' }}
          />
        ))
      ))}
    </div>
  );
}

/* ─── Car (top-down, facing up the road) in the logo colours ─ */
/* White body like the logo's bars, gold chevrons from the logo on the roof. */
function TopDownCar() {
  return (
    <svg width="36" height="68" viewBox="0 0 36 68" fill="none" xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-[0_0_14px_rgba(255,170,0,0.4)] transition-transform group-hover:-translate-y-1">
      {/* Headlight beams */}
      <path d="M9 5 L3 -14 L13 -14 Z" fill="#FFAA00" opacity="0.2" />
      <path d="M27 5 L23 -14 L33 -14 Z" fill="#FFAA00" opacity="0.2" />
      {/* Wheels */}
      <rect x="0" y="13" width="5" height="12" rx="2" fill="#2A2A2A" />
      <rect x="31" y="13" width="5" height="12" rx="2" fill="#2A2A2A" />
      <rect x="0" y="45" width="5" height="12" rx="2" fill="#2A2A2A" />
      <rect x="31" y="45" width="5" height="12" rx="2" fill="#2A2A2A" />
      {/* Body */}
      <rect x="3" y="2" width="30" height="64" rx="12" fill="#FFFFFF" stroke="#0A0A0A" strokeOpacity="0.25" />
      {/* Windscreen and rear window */}
      <path d="M8 19 Q18 14 28 19 L26 27 Q18 25 10 27 Z" fill="#0A0A0A" />
      <path d="M10 48 Q18 50 26 48 L27 54 Q18 57 9 54 Z" fill="#0A0A0A" />
      {/* Roof with the logo's three gold chevrons */}
      <rect x="9" y="28" width="18" height="19" rx="3" fill="#F2F2F2" />
      <path d="M12 34 L18 30 L24 34 L22.5 36 L18 33 L13.5 36 Z" fill="#FFAA00" />
      <path d="M12 39 L18 35 L24 39 L22.5 41 L18 38 L13.5 41 Z" fill="#FFAA00" />
      <path d="M13.5 44 L18 41 L22.5 44 L21.3 45.6 L18 43.4 L14.7 45.6 Z" fill="#FFAA00" />
      {/* Gold headlights, red tail lights */}
      <rect x="7" y="3" width="7" height="3" rx="1.5" fill="#FFAA00" />
      <rect x="22" y="3" width="7" height="3" rx="1.5" fill="#FFAA00" />
      <rect x="7" y="62" width="7" height="2.5" rx="1.25" fill="#FF3B30" />
      <rect x="22" y="62" width="7" height="2.5" rx="1.25" fill="#FF3B30" />
    </svg>
  );
}

/* ─── Departure badge (hero) ───────────────────────────────── */
/* A departure-board ticket: where trips start (the six southwest states, cycling
   like a split-flap board) and where they can go (anywhere in Nigeria). */
const ORIGIN_STATES = ['Lagos', 'Ogun', 'Oyo', 'Osun', 'Ondo', 'Ekiti'];

function DepartureBadge() {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % ORIGIN_STATES.length), 2200);
    return () => clearInterval(timer);
  }, [reduceMotion]);

  return (
    <div
      className="inline-flex items-stretch overflow-hidden rounded-md border border-white/10 bg-surface/90 backdrop-blur
                 text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] shadow-[0_8px_30px_rgba(0,0,0,0.45)]"
      aria-label={`Departing from ${ORIGIN_STATES.join(', ')} to anywhere in Nigeria`}
    >
      {/* Gold tab with the logo chevrons */}
      <span className="flex items-center gap-1.5 bg-gold text-black px-2.5 sm:px-3 py-2">
        <svg width="12" height="12" viewBox="0 0 44 40" aria-hidden="true">
          <path d="M0 10 L22 0 L44 10 L38 18 L22 10 L6 18 Z" fill="currentColor" />
          <path d="M6 26 L22 18 L38 26 L33 33 L22 27 L11 33 Z" fill="currentColor" />
        </svg>
        Departing
      </span>

      {/* Split-flap origin */}
      <span className="relative flex items-center justify-center w-[4.6rem] sm:w-[5.6rem] px-2 text-white [perspective:400px]
                       border-r border-dashed border-white/15" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={ORIGIN_STATES[index]}
            initial={{ rotateX: -90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            exit={{ rotateX: 90, opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            style={{ transformOrigin: '50% 50%' }}
            className="block"
          >
            {ORIGIN_STATES[index]}
          </motion.span>
        </AnimatePresence>
        {/* split-flap seam */}
        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-border" />
      </span>

      {/* Route arrow + destination */}
      <span className="flex items-center gap-2 px-2.5 sm:px-3 py-2 text-gray-300" aria-hidden="true">
        <svg width="26" height="8" viewBox="0 0 26 8" className="text-gold shrink-0 hidden sm:block">
          <line x1="0" y1="4" x2="20" y2="4" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d="M19 0.5 L25 4 L19 7.5 Z" fill="currentColor" />
        </svg>
        <span className="sm:hidden text-gold">→</span>
        <span className="hidden sm:inline">Anywhere in Nigeria</span>
        <span className="sm:hidden">Nationwide</span>
      </span>
    </div>
  );
}

/* ─── Navbar ────────────────────────────────────────────────── */
function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <motion.nav
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      style={{ background: scrolled || menuOpen ? 'rgb(var(--bg) / 0.95)' : 'linear-gradient(to bottom, rgb(var(--bg) / 0.9), rgb(var(--bg) / 0))',
               backdropFilter: scrolled || menuOpen ? 'blur(12px)' : 'none',
               borderBottom: scrolled ? '1px solid rgb(var(--border))' : 'none' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 md:py-4 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 sm:gap-3 shrink-0">
          <BrandLogo size={32} />
          <span className="text-white font-bold text-lg sm:text-xl tracking-tight whitespace-nowrap">White Wheels</span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-5 lg:gap-8">
          {['Fleet', 'How It Works', 'Contact'].map((item) => (
            <a key={item} href={`#${item.toLowerCase().replace(/\s+/g, '-')}`}
              className="text-gray-400 hover:text-white transition-colors text-sm font-medium whitespace-nowrap">
              {item}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-2 lg:gap-3 shrink-0">
          <ThemeToggle />
          <Link href={ROUTES.LOGIN}
            className="px-4 py-2 text-sm text-gray-300 hover:text-white transition-colors font-medium">
            Login
          </Link>
          <Link href={ROUTES.SIGNUP}
            className="px-5 py-2 bg-gold text-black text-sm font-semibold rounded-lg hover:bg-yellow-400 transition-colors">
            Get Started
          </Link>
        </div>

        {/* Mobile hamburger */}
        <div className="md:hidden flex items-center gap-2">
        <ThemeToggle />
        <button className="md:hidden text-white p-1" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          className="md:hidden bg-surface border-t border-border px-6 py-4 flex flex-col gap-4">
          {['Fleet', 'How It Works', 'Contact'].map((item) => (
            <a key={item} href={`#${item.toLowerCase().replace(/\s+/g, '-')}`}
              className="text-gray-400 hover:text-white py-2" onClick={() => setMenuOpen(false)}>
              {item}
            </a>
          ))}
          <Link href={ROUTES.LOGIN} className="text-gray-300 py-2" onClick={() => setMenuOpen(false)}>Login</Link>
          <Link href={ROUTES.SIGNUP}
            className="bg-gold text-black py-3 rounded-lg font-semibold text-center" onClick={() => setMenuOpen(false)}>
            Get Started
          </Link>
        </motion.div>
      )}
    </motion.nav>
  );
}

/* ─── Hero ──────────────────────────────────────────────────── */
function Hero() {
  const stats = usePlatformStats();
  return (
    // pt reserves the fixed navbar's height; pb leaves the road for the car at the bottom.
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-surface-dark pt-28 pb-36 md:pt-32">
      <RoadLines />
      {/* Radial glow */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 60%, rgba(255,170,0,0.08) 0%, transparent 70%)' }} />

      <div className="relative z-10 text-center px-6 max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="mb-6 md:mb-8 [@media(max-height:820px)]:mb-4">
          <DepartureBadge />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1 }}
          // Scales with the smaller of width and height so two lines always fit on screen.
          style={{ fontSize: 'clamp(2.25rem, min(9vw, 11vh), 6rem)' }}
          className="font-black tracking-tight text-white leading-[0.95] mb-5 md:mb-6 [@media(max-height:820px)]:mb-4">
          Move Together.
          <br />
          <span className="text-gold">Arrive Premium.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.25 }}
          className="text-gray-400 text-base sm:text-lg md:text-xl max-w-2xl mx-auto mb-8 md:mb-10 [@media(max-height:820px)]:mb-6 leading-relaxed">
          Book a vehicle for your group or send a parcel anywhere in Nigeria.
          Vetted fleet, secure payments, real-time tracking.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.4 }}
          className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center items-stretch sm:items-center max-w-xs sm:max-w-none mx-auto">
          <Link href={ROUTES.SIGNUP}
            className="inline-flex items-center justify-center gap-2 bg-gold text-black px-7 py-3.5 md:px-8 md:py-4 [@media(max-height:820px)]:py-3 rounded-xl font-bold text-base md:text-lg hover:bg-yellow-400 transition-all glow-gold">
            Book a Ride <ChevronRight size={20} />
          </Link>
          <Link href={ROUTES.SIGNUP}
            className="inline-flex items-center justify-center gap-2 border border-gold/50 text-gold px-7 py-3.5 md:px-8 md:py-4 [@media(max-height:820px)]:py-3 rounded-xl font-semibold text-base md:text-lg hover:bg-gold/10 transition-all">
            Send a Parcel <Package size={20} />
          </Link>
        </motion.div>

        {/* Stat strip */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.7 }}
          className="mt-10 md:mt-14 [@media(max-height:820px)]:mt-8 grid grid-cols-3 gap-4 sm:gap-8 md:gap-16 max-w-xl mx-auto">
          {stats.map(({ label, value, suffix }) => (
            <div key={label} className="text-center">
              <div className="text-2xl sm:text-3xl font-black text-gold whitespace-nowrap">
                {value}
                {suffix && <span className="ml-1 align-baseline text-sm sm:text-base font-bold text-gold/80">{suffix}</span>}
              </div>
              <div className="text-gray-500 text-xs sm:text-sm mt-1">{label}</div>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Scroll cue: a car driving up the centre of the road. The outer element
          centres it (no animation); the inner one bobs, so the transforms never clash. */}
      <a href="#fleet" aria-label="Scroll to the fleet"
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 group">
        <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}>
          <TopDownCar />
        </motion.div>
      </a>
    </section>
  );
}

/* ─── How It Works ──────────────────────────────────────────── */
function HowItWorks() {
  const steps = [
    { n: '01', title: 'Choose Your Vehicle', desc: 'Select a vehicle based on your group size. We match you to the right fleet automatically.' },
    { n: '02', title: 'Set Your Route', desc: 'Enter your pickup and drop-off locations. Round trips and multi-day journeys supported.' },
    { n: '03', title: 'Pay & Ride', desc: 'Pay securely by card, bank transfer or USSD. Pay in full, or pay a 50% deposit and settle the balance 48 hours before pickup.' },
  ];

  return (
    <section id="how-it-works" className="py-24 px-6 bg-surface">
      <div className="max-w-6xl mx-auto">
        <motion.div className="text-center mb-16"
          initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
          <span className="text-gold text-sm font-semibold uppercase tracking-widest">Simple Process</span>
          <h2 className="text-4xl md:text-5xl font-black text-white mt-3">From Booking<br />to Boarding</h2>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8 relative">
          {/* Connecting line */}
          <div className="hidden md:block absolute top-10 left-1/6 right-1/6 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" style={{ top: '2.5rem' }} />

          {steps.map((step, i) => (
            <motion.div key={step.n}
              initial={{ opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.5, delay: i * 0.15 }}
              className="text-center">
              <div className="w-16 h-16 rounded-full border-2 border-gold bg-gold/10 flex items-center justify-center text-gold text-xl font-black mx-auto mb-6">
                {step.n}
              </div>
              <h3 className="text-white font-bold text-xl mb-3">{step.title}</h3>
              <p className="text-gray-400 leading-relaxed text-sm">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Why White Wheels ──────────────────────────────────────── */
function WhyUs() {
  const reasons = [
    { icon: Shield,  title: 'Company Fleet',       desc: 'No marketplace guesswork — every vehicle is owned, vetted, and operated by White Wheels.' },
    { icon: Users,   title: 'Built for Groups',     desc: 'From a solo airport run to a convoy of buses for a wedding. One organizer, everyone rides.' },
    { icon: Package, title: 'Parcel Delivery',      desc: 'Send documents and parcels door to door. Now in early access, with online pricing and payment coming soon.' },
    { icon: Clock,   title: 'On Your Schedule',     desc: 'One-way, round-trip, or multi-day journeys. Plan ahead or book on the go.' },
    { icon: MapPin,  title: 'Anywhere in Nigeria',  desc: 'Operations launch in Southwest Nigeria. Vehicles travel nationwide for your booked trip.' },
    { icon: Car,     title: 'Premium Experience',   desc: 'Meticulously maintained vehicles and professional drivers for every trip.' },
  ];

  return (
    <section className="py-24 px-6 bg-surface-dark">
      <div className="max-w-6xl mx-auto">
        <motion.div className="text-center mb-16"
          initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          <span className="text-gold text-sm font-semibold uppercase tracking-widest">Why Choose Us</span>
          <h2 className="text-4xl md:text-5xl font-black text-white mt-3">The White Wheels<br />Difference</h2>
        </motion.div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {reasons.map(({ icon: Icon, title, desc }, i) => (
            <motion.div key={title}
              initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="bg-surface border border-border rounded-2xl p-6 hover:border-gold/30 transition-colors group">
              <div className="w-12 h-12 bg-gold/10 rounded-xl flex items-center justify-center mb-5 group-hover:bg-gold/20 transition-colors">
                <Icon size={22} className="text-gold" />
              </div>
              <h3 className="text-white font-semibold text-lg mb-2">{title}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── CTA Banner ────────────────────────────────────────────── */
function CtaBanner() {
  return (
    <section className="py-24 px-6 bg-surface relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 50%, rgba(255,170,0,0.07) 0%, transparent 70%)' }} />
      <div className="relative max-w-3xl mx-auto text-center">
        <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          <h2 className="text-4xl md:text-6xl font-black text-white mb-6">Ready to Roll?</h2>
          <p className="text-gray-400 text-lg mb-10">Join thousands of groups and businesses that trust White Wheels for premium transport.</p>
          <Link href={ROUTES.SIGNUP}
            className="inline-flex items-center gap-2 bg-gold text-black px-10 py-5 rounded-xl font-bold text-xl hover:bg-yellow-400 transition-all glow-gold">
            Start Booking <ChevronRight size={22} />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Footer ────────────────────────────────────────────────── */
function Footer() {
  return (
    <footer id="contact" className="bg-surface-dark border-t border-border py-12 px-6">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <Link href="/" aria-label="White Wheels home" className="flex items-center gap-3">
          <BrandLogo size={28} />
          <span className="text-white font-bold">White Wheels</span>
        </Link>
        <p className="text-gray-500 text-sm">© 2026 White Wheels (Transports). All rights reserved.</p>
        <div className="flex gap-6">
          {['About', 'Privacy', 'Terms', 'Contact'].map((l) => (
            <a key={l} href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">{l}</a>
          ))}
        </div>
      </div>
      {/* CC BY 4.0 requires crediting the 3D model authors (see public/models/fleet/CREDITS.md) */}
      <p className="max-w-6xl mx-auto mt-6 text-xs leading-relaxed text-gray-600">
        Fleet pictures rendered from 3D models, restyled in White Wheels livery, adapted from Sketchfab under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
          CC BY 4.0
        </a>
        :{' '}
        <a href="https://sketchfab.com/3d-models/236a5a6e2fa6420fbdf641f4800cd544" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
          Toyota Camry 2020
        </a>{' '}
        by ItsDiyor,{' '}
        <a href="https://sketchfab.com/3d-models/cddcf39773b84b62ac5f247d18eadda2" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
          Toyota Hiace L2H3 GLX 2020
        </a>{' '}
        by aeroux,{' '}
        <a href="https://sketchfab.com/3d-models/b59e858adf6944ecba44bd4ce88acfa5" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
          Toyota Coaster 2017
        </a>{' '}
        by Emmetv96,{' '}
        <a href="https://sketchfab.com/3d-models/4aabf2a85abd43f98fc4e5f2a5ae62f1" target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
          delivery motorbike
        </a>{' '}
        by caitlin_pillay.
      </p>
    </footer>
  );
}

/* ─── Page ──────────────────────────────────────────────────── */
export default function HomePage() {
  return (
    <main>
      <Navbar />
      <Hero />
      <FleetShowcase />
      <HowItWorks />
      <WhyUs />
      <CtaBanner />
      <Footer />
    </main>
  );
}
