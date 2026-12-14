'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/lib/api/client';
import { ROUTES } from '@/lib/constants';
import { AuthDivider, GOOGLE_LOGIN_ERRORS, GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { usePlatformStats } from '@/hooks/usePlatformStats';
import { InlineLoader } from '@/components/ui/BrandLoader';

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});
type FormData = z.infer<typeof schema>;

function WheelsLogo() {
  return (
    <svg width="48" height="48" viewBox="0 0 100 100" fill="none">
      <rect x="8" y="25" width="18" height="58" rx="3" fill="currentColor" transform="rotate(-8 8 25)" />
      <rect x="74" y="25" width="18" height="58" rx="3" fill="currentColor" transform="rotate(8 74 25)" />
      <path d="M28 20 L50 10 L72 20 L66 28 L50 20 L34 28 Z" fill="#FFAA00" />
      <path d="M28 38 L50 28 L72 38 L66 46 L50 38 L34 46 Z" fill="#FFAA00" />
      <path d="M34 56 L50 46 L66 56 L62 64 L50 56 L38 64 Z" fill="#FFAA00" />
    </svg>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const stats = usePlatformStats();

  // The API's Google flow redirects here with ?error=<code> when sign-in fails.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error');
    if (code) toast.error(GOOGLE_LOGIN_ERRORS[code] ?? GOOGLE_LOGIN_ERRORS.google_failed, { id: 'google-error' });
  }, []);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(data: FormData) {
    setLoading(true);
    try {
      await login(data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-dark flex">
      {/* Left — brand panel */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-surface flex-col justify-between p-12 overflow-hidden">
        {/* Road lines */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {[0,1,2,3,4].map((i) => (
            <div key={i} className="absolute left-1/2 w-1 rounded-full bg-gold opacity-30 animate-road-line"
              style={{ height: 70, top: -70 + i * 160, animationDelay: `${i * 0.4}s` }} />
          ))}
          <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 60%, rgba(255,170,0,0.07) 0%, transparent 70%)' }} />
        </div>
        <Link href={ROUTES.HOME} aria-label="White Wheels home" className="relative z-10 flex items-center gap-3 w-fit">
          <WheelsLogo />
          <span className="text-white font-bold text-2xl">White Wheels</span>
        </Link>
        <div className="relative z-10">
          <h2 className="text-4xl font-black text-white leading-tight mb-4">Move Together.<br /><span className="text-gold">Arrive Premium.</span></h2>
          <p className="text-gray-400 text-lg">Premium fleet transport for groups and couriers across Southwest Nigeria.</p>
        </div>
        <div className="relative z-10 flex gap-8">
          {stats.map(({ value, suffix, label }) => (
            <div key={label}>
              <div className="text-2xl font-black text-gold whitespace-nowrap">
                {value}
                {suffix && <span className="ml-1 text-sm font-bold text-gold/80">{suffix}</span>}
              </div>
              <div className="text-gray-500 text-xs">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right — form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <Link href={ROUTES.HOME} aria-label="White Wheels home" className="lg:hidden flex items-center gap-2 mb-10 w-fit">
            <WheelsLogo />
            <span className="text-white font-bold text-xl">White Wheels</span>
          </Link>
          <h1 className="text-3xl font-black text-white mb-2">Welcome back</h1>
          <p className="text-gray-400 mb-8">Sign in to your account</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <label className="block text-sm text-gray-400 mb-1.5">Email address</label>
              <input {...register('email')} type="email" placeholder="you@example.com"
                className="w-full bg-surface border border-border rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-gold transition-colors" />
              {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-1.5">Password</label>
              <div className="relative">
                <input {...register('password')} type={showPw ? 'text' : 'password'} placeholder="••••••••"
                  className="w-full bg-surface border border-border rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-gold transition-colors pr-12" />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300">
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password.message}</p>}
            </div>

            <button type="submit" disabled={loading}
              className="w-full bg-gold text-black font-bold py-3.5 rounded-xl hover:bg-yellow-400 transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
              {loading ? <InlineLoader size={22} className="text-black" /> : <>Sign In <ChevronRight size={18} /></>}
            </button>
          </form>

          <AuthDivider />
          <GoogleAuthButton mode="login" />

          <p className="text-center text-gray-500 text-sm mt-8">
            New to White Wheels?{' '}
            <Link href={ROUTES.SIGNUP} className="text-gold hover:underline font-medium">Create account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
