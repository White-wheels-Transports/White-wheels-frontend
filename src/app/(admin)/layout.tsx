'use client';

import { NotificationBell } from '@/components/layout/NotificationBell';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  CarFront,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  IdCard,
  ScrollText,
  CircleDollarSign,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  ReceiptText,
  ShieldCheck,
  Settings2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useAuth } from '@/hooks/useAuth';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getInitials } from '@/lib/utils';
import { WorkspaceNavLink } from '@/components/layout/WorkspaceNavLink';
import { FullPageLoader } from '@/components/ui/BrandLoader';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { useQuery } from '@tanstack/react-query';
import { ChatProvider } from '@/components/chat/ChatProvider';
import { chatKeys, getUnread } from '@/lib/api/chat';
import { listRefundsNeedingAttention, refundKeys } from '@/lib/api/refunds';
import { documentKeys, listJobs } from '@/lib/api/documents';

const ADMIN_NAV = [
  { label: 'Overview', href: '/admin', icon: LayoutDashboard },
  { label: 'Booking requests', href: '/admin/bookings', icon: ClipboardList },
  { label: 'Messages', href: '/admin/chat', icon: MessageCircle },
  { label: 'Courier requests', href: '/admin/courier', icon: Package },
  { label: 'Payments', href: '/admin/payments', icon: CreditCard },
  { label: 'Refunds', href: '/admin/refunds', icon: ReceiptText },
  { label: 'Receipts & invoices', href: '/admin/documents', icon: FileText },
  { label: 'Drivers & vehicles', href: '/admin/drivers', icon: IdCard },
  { label: 'Fleet', href: '/admin/fleet', icon: CarFront },
  { label: 'Pricing', href: '/admin/pricing', icon: CircleDollarSign },
  { label: 'Settings', href: '/admin/settings', icon: Settings2 },
  { label: 'Users & staff', href: '/admin/users', icon: UsersRound },
  { label: 'Audit trail', href: '/admin/audit', icon: ScrollText },
];

function pageTitle(pathname: string) {
  if (pathname.startsWith('/admin/chat')) return 'Customer messages';
  if (pathname.startsWith('/admin/courier')) return 'Courier requests';
  if (pathname.startsWith('/admin/payments')) return 'Payments';
  if (pathname.startsWith('/admin/refunds')) return 'Refunds';
  if (pathname.startsWith('/admin/documents')) return 'Receipts & invoices';
  if (pathname.startsWith('/admin/drivers')) return 'Drivers & vehicles';
  if (pathname.startsWith('/admin/audit')) return 'Audit trail';
  if (pathname.startsWith('/admin/fleet')) return 'Fleet management';
  if (pathname.startsWith('/admin/pricing')) return 'Pricing & distances';
  if (pathname.startsWith('/admin/settings')) return 'Platform settings';
  if (pathname.startsWith('/admin/bookings')) return 'Booking requests';
  if (pathname.startsWith('/admin/users')) return 'Users & staff';
  return 'Operations overview';
}

function AdminNavigation({
  pathname,
  canManageUsers,
  collapsed,
  onNavigate,
}: {
  pathname: string;
  canManageUsers: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const unread = useQuery({ queryKey: chatKeys.unread, queryFn: getUnread, staleTime: 30_000 });
  const refunds = useQuery({ queryKey: refundKeys.attention, queryFn: listRefundsNeedingAttention, staleTime: 60_000, refetchInterval: 5 * 60_000 });
  const failedJobs = useQuery({ queryKey: documentKeys.jobs('failed'), queryFn: () => listJobs('failed'), staleTime: 60_000, refetchInterval: 5 * 60_000 });
  // The menu scrolls on short screens: keep the current page's link in view.
  useEffect(() => {
    document.querySelector('nav[aria-label="Admin navigation"] [aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [pathname]);
  return (
    <nav aria-label="Admin navigation" className={`scrollbar-hidden min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain py-5 ${collapsed ? 'px-2' : 'px-3'}`}>
      {!collapsed && <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600">Workspace</p>}
      {ADMIN_NAV.filter(({ href }) => (
        (href !== '/admin/users' || canManageUsers) &&
        (href !== '/admin/settings' || canManageUsers) &&
        (href !== '/admin/audit' || canManageUsers)
      )).map(({ label, href, icon: Icon }) => {
        const active = pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
        return (
          <WorkspaceNavLink
            key={href}
            label={label}
            href={href}
            icon={Icon}
            active={active}
            collapsed={collapsed}
            onNavigate={onNavigate}
            badge={href === '/admin/chat' ? (unread.data?.unread ?? 0) : href === '/admin/refunds' ? (refunds.data?.length ?? 0) : href === '/admin/documents' ? (failedJobs.data?.counts.failed ?? 0) : 0}
          />
        );
      })}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const { logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const canAccessAdmin = user?.role === 'admin' || user?.role === 'sub_admin' || user?.role === 'staff';
  const canManageUsers = user?.role === 'admin' || user?.role === 'sub_admin';

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) router.replace('/login');
      else if (!canAccessAdmin) router.replace('/dashboard');
      else if (!canManageUsers && pathname.startsWith('/admin/users')) router.replace('/admin/bookings');
    }
  }, [canAccessAdmin, canManageUsers, isAuthenticated, isLoading, pathname, router]);

  if (
    isLoading ||
    !isAuthenticated ||
    !canAccessAdmin ||
    !user ||
    (!canManageUsers && pathname.startsWith('/admin/users'))
  ) {
    return (
      <FullPageLoader label="Loading operations…" />
    );
  }

  const authenticatedUser = user;

  function renderSidebar(collapsed: boolean, onNavigate?: () => void) {
    return (
      <aside className={`flex h-dvh min-h-0 flex-col overflow-hidden border-r border-border bg-surface/95 backdrop-blur-xl ${collapsed ? 'w-20' : 'w-[260px]'}`}>
      <div className={`flex h-[76px] shrink-0 items-center border-b border-border ${collapsed ? 'justify-center px-2' : 'gap-3 px-5'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-raised ring-1 ring-inset ring-border" aria-hidden="true">
          <BrandLogo size={28} className="text-white" />
        </span>
        {!collapsed && <span>
          <span className="block text-base font-bold tracking-tight text-white">White Wheels</span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500">
            Operations
          </span>
        </span>}
      </div>

      <AdminNavigation
        pathname={pathname}
        canManageUsers={canManageUsers}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />

      {!collapsed && <div className="mx-4 mb-4 shrink-0 rounded-2xl border border-gold/15 [@media(max-height:960px)]:hidden bg-gradient-to-br from-gold/[0.08] to-transparent p-4">
        <div className="flex items-center gap-2 text-gold">
          <ShieldCheck size={16} />
          <p className="text-xs font-semibold text-white">Admin workspace</p>
        </div>
        <p className="mt-2 text-xs leading-5 text-gray-500">
          Account access and operational tools are restricted to authorized staff.
        </p>
      </div>}

      <div className={`flex shrink-0 items-center border-t border-border py-3 ${collapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
        {!collapsed && <span className="text-xs font-medium text-gray-500">Appearance</span>}
        <ThemeToggle />
      </div>

      <div className={`shrink-0 border-t border-border ${collapsed ? 'px-2 py-4' : 'p-4'}`}>
        <div className={`flex items-center rounded-xl ${collapsed ? 'flex-col justify-center gap-3' : 'gap-3 bg-surface-raised/60 p-3'}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold text-sm font-bold text-black">
            {getInitials(authenticatedUser.fullName)}
          </div>
          {!collapsed && <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{authenticatedUser.fullName}</p>
            <p className="truncate text-xs capitalize text-gray-500">{authenticatedUser.role.replace('_', ' ')}</p>
          </div>}
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            title="Sign out"
            className={`flex shrink-0 items-center justify-center text-gray-500 transition-colors hover:bg-red-400/10 hover:text-red-400 ${collapsed ? 'h-10 w-10 rounded-xl border border-border hover:border-red-400/30' : 'rounded-lg p-2'}`}
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
      </aside>
    );
  }

  return (
    <ChatProvider onOpen={(id) => router.push(`/admin/chat?c=${id}`)}>
    <div className="relative flex min-h-screen bg-surface-dark">
      <div
        className="pointer-events-none fixed inset-0"
        style={{ background: 'radial-gradient(ellipse at 80% 0%, rgba(255,170,0,0.055), transparent 38%)' }}
      />

      <div className="fixed left-0 top-0 z-40 hidden h-dvh lg:block">{renderSidebar(sidebarCollapsed)}</div>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close admin navigation"
            className="fixed inset-0 cursor-default bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 flex h-full min-h-0 flex-col">
            <div className="absolute right-3 top-3 z-20">
              <button
                type="button"
                aria-label="Close admin navigation"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg bg-surface-raised p-2 text-gray-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            {renderSidebar(false, () => setSidebarOpen(false))}
          </div>
        </div>
      )}

      <div className={`relative z-10 flex min-h-screen min-w-0 flex-1 flex-col transition-[margin] duration-200 ${sidebarCollapsed ? 'lg:ml-20' : 'lg:ml-[260px]'}`}>
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-border/80 bg-surface/90 px-4 backdrop-blur-xl sm:px-6 lg:h-[76px] lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-border bg-surface-raised p-2 text-gray-300 transition-colors hover:text-white lg:hidden"
            >
              <Menu size={19} />
            </button>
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
              <p className="hidden text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600 sm:block">
                Operations workspace
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white">{pageTitle(pathname)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
          <NotificationBell />
          <Link
            href="/profile"
            className="flex items-center gap-2 rounded-xl border border-border bg-surface-raised/70 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:border-gold/30 hover:text-white"
          >
            <UserRound size={15} className="text-gold" />
            <span className="hidden sm:inline">My profile</span>
          </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
    </ChatProvider>
  );
}
