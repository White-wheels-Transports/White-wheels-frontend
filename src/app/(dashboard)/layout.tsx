'use client';

import { NotificationBell } from '@/components/layout/NotificationBell';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CarFront, ChevronLeft, ChevronRight, Menu } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { Sidebar } from '@/components/layout/Sidebar';
import { isBackOfficeRole, ROUTES } from '@/lib/constants';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { FullPageLoader } from '@/components/ui/BrandLoader';
import { ChatProvider } from '@/components/chat/ChatProvider';
import { ChatWidget } from '@/components/chat/ChatWidget';
import { useChatStore } from '@/store/chat';

function currentPageTitle(pathname: string) {
  if (pathname.startsWith(ROUTES.NEW_BOOKING)) return 'Book a ride';
  if (pathname.startsWith(ROUTES.BOOKINGS)) return 'My bookings';
  if (pathname.startsWith(ROUTES.COURIER)) return 'Courier & parcels';
  if (pathname.startsWith(ROUTES.PASSENGERS)) return 'Saved passengers';
  if (pathname.startsWith(ROUTES.PROFILE)) return 'Your profile';
  return 'Dashboard';
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const redirectToOperations = pathname === ROUTES.DASHBOARD && isBackOfficeRole(user?.role);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace(ROUTES.LOGIN);
    else if (redirectToOperations) router.replace(ROUTES.ADMIN);
  }, [isAuthenticated, isLoading, redirectToOperations, router]);

  if (isLoading || redirectToOperations) {
    return (
      <FullPageLoader label="Loading your dashboard…" />
    );
  }

  if (!isAuthenticated) return null;

  const isCustomer = user?.role === 'user';
  const openChat = (conversationId: string) =>
    isCustomer
      ? useChatStore.getState().openWidget({ conversationId })
      : router.push(`/admin/chat?c=${conversationId}`);

  return (
    <ChatProvider onOpen={openChat}>
    <div className="relative flex min-h-screen bg-surface-dark">
      <div
        className="pointer-events-none fixed inset-0"
        style={{ background: 'radial-gradient(ellipse at 80% 0%, rgba(255,170,0,0.055), transparent 38%)' }}
      />
      {/* Desktop sidebar */}
      <div className="fixed left-0 top-0 z-40 hidden h-dvh lg:block">
        <Sidebar collapsed={sidebarCollapsed} />
      </div>

      {/* Mobile overlay sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 cursor-default bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 flex h-full min-h-0 flex-col">
            <Sidebar onClose={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className={`relative z-10 flex min-h-screen min-w-0 flex-1 flex-col transition-[margin] duration-200 ${sidebarCollapsed ? 'lg:ml-20' : 'lg:ml-[272px]'}`}>
        {/* Mobile top bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface/90 px-4 py-3 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setSidebarOpen(true)}
            className="rounded-xl border border-border bg-surface-raised p-2 text-gray-300 transition-colors hover:text-white"
          >
            <Menu size={19} />
          </button>
          <div className="flex items-center gap-2 text-sm font-bold tracking-tight text-white" aria-label="White Wheels passenger portal">
            <CarFront size={19} className="text-gold" aria-hidden="true" />
            White <span className="text-gold">Wheels</span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle className="h-9 w-9" />
          </div>
        </div>

        <header className="hidden h-[72px] items-center justify-between border-b border-border/80 bg-surface/40 px-8 backdrop-blur lg:flex">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-raised text-gray-400 transition-colors hover:border-gold/40 hover:text-white lg:inline-flex"
            >
              {sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
            <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600">Passenger workspace</p>
            <p className="mt-1 text-sm font-semibold text-white">{currentPageTitle(pathname)}</p>
            </div>
          </div>
          <NotificationBell />
        </header>

        {/* Bottom room so the floating chat button never covers page actions on phones. */}
        <main className={`min-w-0 flex-1 p-4 sm:p-6 lg:p-8 ${isCustomer ? "pb-28 sm:pb-28 lg:pb-28" : ""}`}>{children}</main>
      </div>
      {isCustomer && <ChatWidget />}
    </div>
    </ChatProvider>
  );
}
