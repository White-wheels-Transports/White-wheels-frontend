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
import { WhiteWheelsLogo } from '@/components/brand/WhiteWheelsLogo';

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});
type FormData = z.infer<typeof schema>;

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
      {/* Left — photorealistic in-vehicle cabin panel */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#0B1220] flex-col justify-between p-12 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <img
            src="/images/hero-cockpit.jpg"
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/55 to-[#0B1220]/45" />
        </div>
        <Link href={ROUTES.HOME} aria-label="White Wheels home" className="relative z-10 w-fit">
          <WhiteWheelsLogo className="h-10 w-10" showWordmark wordmarkClassName="text-2xl font-bold text-[#F8FAFC]" />
        </Link>
        <div className="relative z-10">
          <h2 className="font-display text-4xl font-bold text-[#F8FAFC] leading-tight mb-4">
            Step inside. Ride together.
          </h2>
          <p className="text-[#CBD5E1] text-lg max-w-md">
            Private company-owned fleet transport for groups and door-to-door courier across Southwest Nigeria.
          </p>
        </div>
        <div className="relative z-10 flex gap-8">
          {stats.map(({ value, suffix, label }) => (
            <div key={label}>
              <div className="font-display text-2xl font-bold tabular-nums text-[#FAAC18] whitespace-nowrap">
                {value}
                {suffix && <span className="ml-1 text-sm font-semibold text-[#FAAC18]/80">{suffix}</span>}
              </div>
              <div className="text-[#94A3B8] text-xs">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right — form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <Link href={ROUTES.HOME} aria-label="White Wheels home" className="lg:hidden flex items-center gap-2 mb-10 w-fit">
            <WhiteWheelsLogo className="h-9 w-9" showWordmark wordmarkClassName="text-xl font-bold text-white" />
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
