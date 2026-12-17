'use client';

import { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { LazyMotion } from 'framer-motion';
import { useAuthStore } from '@/store/auth';
import { onSessionEnded, onSessionRefreshed } from '@/lib/api/client';
import { useEffect, useState } from 'react';

// Use `m.*` (not `motion.*`) in components: `strict` throws in dev if a full
// `motion` component sneaks back in and re-adds the whole library to the bundle.
const loadMotionFeatures = () => import('@/lib/motion-features').then((mod) => mod.default);

function AuthInit({ children }: { children: ReactNode }) {
  const initAuth = useAuthStore((s) => s.initAuth);

  useEffect(() => {
    // Background refreshes keep the user up to date; a dead session clears the UI
    // (protected layouts then redirect to /login, without a full page reload).
    onSessionRefreshed((result) =>
      useAuthStore.setState({ user: result.user, isAuthenticated: true, isLoading: false }),
    );
    onSessionEnded(() => useAuthStore.getState().clearAuth());
    void initAuth();
  }, [initAuth]);

  return <>{children}</>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <QueryClientProvider client={queryClient}>
        <AuthInit>
          {children}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: '#111111',
                color: '#ffffff',
                border: '1px solid #1E1E1E',
                borderRadius: '0.75rem',
                fontSize: '0.875rem',
              },
              success: {
                iconTheme: {
                  primary: '#FFAA00',
                  secondary: '#000000',
                },
              },
              error: {
                iconTheme: {
                  primary: '#EF4444',
                  secondary: '#ffffff',
                },
              },
            }}
          />
        </AuthInit>
      </QueryClientProvider>
    </LazyMotion>
  );
}
