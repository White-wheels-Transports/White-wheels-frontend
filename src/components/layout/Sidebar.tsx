'use client';

import { usePathname } from 'next/navigation';
import { LayoutDashboard, Calendar, Car, Package, User, UsersRound, Shield, LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { useAuth } from '@/hooks/useAuth';
import { getInitials } from '@/lib/utils';
import { ROUTES } from '@/lib/constants';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { WorkspaceNavLink } from '@/components/layout/WorkspaceNavLink';
import type { UserRole } from '@/types/user';
import { BrandLogo } from '@/components/ui/BrandLogo';

const NAV = [
  { label: 'Dashboard', href: ROUTES.DASHBOARD, icon: LayoutDashboard },
  { label: 'My Bookings', href: ROUTES.BOOKINGS, icon: Calendar },
  { label: 'Book a Ride', href: ROUTES.NEW_BOOKING, icon: Car },
  { label: 'Send Parcel', href: ROUTES.COURIER, icon: Package },
  { label: 'Profile', href: ROUTES.PROFILE, icon: User },
  { label: 'Saved passengers', href: ROUTES.PASSENGERS, icon: UsersRound },
];

const ADMIN_ROLES: UserRole[] = ['admin', 'sub_admin', 'staff'];

export function Sidebar({ onClose, collapsed = false }: { onClose?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const { logout } = useAuth();

  const navItems = [
    ...NAV,
    ...(user && ADMIN_ROLES.includes(user.role) ? [{ label: 'Operations', href: ROUTES.ADMIN, icon: Shield }] : []),
  ];
  const exactActiveHref = navItems.find(({ href }) => pathname === href)?.href;

  return (
    <aside className={`flex h-dvh min-h-0 flex-col overflow-hidden border-r border-border bg-surface/95 backdrop-blur-xl ${collapsed ? 'w-20' : 'w-[272px]'}`}>
      <div className={`flex h-[72px] shrink-0 items-center border-b border-border ${collapsed ? 'justify-center px-2' : 'gap-3 px-5'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-raised ring-1 ring-inset ring-border" aria-hidden="true">
          <BrandLogo size={28} className="text-white" />
        </span>
        {!collapsed && <span className="min-w-0">
          <span className="block text-base font-bold tracking-tight text-white">White Wheels</span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500">Passenger portal</span>
        </span>}
      </div>

      {/* Nav */}
      <nav aria-label="Passenger navigation" className={`min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain py-5 ${collapsed ? 'px-2' : 'px-3'}`}>
        {!collapsed && <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600">Your workspace</p>}
        {navItems.map(({ label, href, icon: Icon }) => {
          const active = exactActiveHref
            ? href === exactActiveHref
            : pathname.startsWith(`${href}/`);
          return (
            <WorkspaceNavLink
              key={href}
              label={label}
              href={href}
              icon={Icon}
              active={active}
              collapsed={collapsed}
              onNavigate={onClose}
            />
          );
        })}
      </nav>

      {!collapsed && <div className="mx-4 mb-4 shrink-0 rounded-2xl border border-gold/15 bg-gradient-to-br from-gold/[0.08] to-transparent p-4">
        <p className="text-xs font-semibold text-white">Travel, made simpler.</p>
        <p className="mt-1 text-xs leading-5 text-gray-500">Your trips and parcel requests, together in one place.</p>
      </div>}

      <div className={`flex shrink-0 items-center border-t border-border py-3 ${collapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
        {!collapsed && <span className="text-xs font-medium text-gray-500">Appearance</span>}
        <ThemeToggle />
      </div>

      {user && (
        <div className={`shrink-0 border-t border-border ${collapsed ? 'px-2 py-4' : 'p-4'}`}>
          <div className={`flex items-center rounded-xl ${collapsed ? 'flex-col justify-center gap-3' : 'gap-3 bg-surface-raised/60 p-3'}`}>
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold text-sm font-bold text-black">
              {getInitials(user.fullName)}
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-emerald-400" />
            </div>
            {!collapsed && <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
              <p className="truncate text-xs text-gray-500">{user.email}</p>
            </div>}
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              title="Sign out"
              className={`flex shrink-0 items-center justify-center text-gray-500 transition-colors hover:bg-red-400/10 hover:text-red-400 ${collapsed ? 'h-10 w-10 rounded-xl border border-border hover:border-red-400/30' : 'rounded-lg p-2'}`}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
