import {
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  FileCheck2,
  Globe,
  HeartHandshake,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  PlusCircle,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { NotificationBell } from './NotificationBell.tsx';

interface WorkspaceLayoutProps {
  currentPath: string;
  pageTitle: string;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

export function WorkspaceLayout({
  currentPath,
  pageTitle,
  onNavigate,
  children,
}: WorkspaceLayoutProps) {
  const { user, hospital, isDonor, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin = user?.role === 'admin';
  const isHospital = user?.role === 'hospital';
  const isStandardUser = user?.role === 'user';

  const roleLabel = isAdmin
    ? 'Portal Administrator'
    : isHospital
      ? hospital?.verificationStatus === 'Approved'
        ? 'Verified Hospital'
        : 'Hospital Account'
      : isDonor
        ? 'Standard User · Voluntary Donor'
        : 'Standard User';

  const navItems = isAdmin
    ? [
        {
          label: 'Admin Overview',
          path: '/dashboard',
          icon: LayoutDashboard,
        },
        {
          label: 'Hospital Approvals',
          path: '/admin/hospitals',
          icon: Building2,
        },
        {
          label: 'Users & Donors',
          path: '/admin/users',
          icon: Users,
        },
        {
          label: 'All Blood Requests',
          path: '/admin/requests',
          icon: ClipboardList,
        },
        {
          label: 'Statistics & Reports',
          path: '/admin/analytics',
          icon: BarChart3,
        },
        {
          label: 'Notifications',
          path: '/notifications',
          icon: Bell,
        },
        {
          label: 'Profile Settings',
          path: '/profile',
          icon: UserCog,
        },
        {
          label: 'About the Portal',
          path: '/about',
          icon: Info,
        },
        {
          label: 'Portal Home',
          path: '/',
          icon: Globe,
        },
      ]
    : isHospital
      ? [
          {
            label: 'Hospital Overview',
            path: '/dashboard',
            icon: LayoutDashboard,
          },
          {
            label: 'Assigned Requests',
            path: '/hospital/requests',
            icon: ClipboardCheck,
          },
          {
            label: 'Donor Blood Reports',
            path: '/hospital/reports',
            icon: FileCheck2,
          },
          {
            label: 'Donation Records',
            path: '/hospital/donations',
            icon: History,
          },
          {
            label: 'Notifications',
            path: '/notifications',
            icon: Bell,
          },
          {
            label: 'Account Settings',
            path: '/profile',
            icon: UserCog,
          },
          {
            label: 'About the Portal',
            path: '/about',
            icon: Info,
          },
          {
            label: 'Portal Home',
            path: '/',
            icon: Globe,
          },
        ]
      : [
          {
            label: 'Dashboard Overview',
            path: '/dashboard',
            icon: LayoutDashboard,
          },
          {
            label: 'Request Blood',
            path: '/requests/new',
            icon: PlusCircle,
          },
          {
            label: 'My Blood Requests',
            path: '/requests',
            icon: ClipboardList,
          },
          ...(isDonor
            ? [
                {
                  label: 'Matching Requests',
                  path: '/donor/invitations',
                  icon: MailCheck,
                },
                {
                  label: 'Donor Profile',
                  path: '/donor',
                  icon: UserCheck,
                },
                {
                  label: 'Blood Reports',
                  path: '/donor/reports',
                  icon: FileCheck2,
                },
                {
                  label: 'Donation History',
                  path: '/donor/donations',
                  icon: History,
                },
              ]
            : [
                {
                  label: 'Become a Donor',
                  path: '/donor/register',
                  icon: HeartHandshake,
                },
              ]),
          {
            label: 'Notifications',
            path: '/notifications',
            icon: Bell,
          },
          {
            label: 'Profile Settings',
            path: '/profile',
            icon: UserCog,
          },
          {
            label: 'About the Portal',
            path: '/about',
            icon: Info,
          },
          {
            label: 'Portal Home',
            path: '/',
            icon: Globe,
          },
        ];

  const handleGo = (path: string) => {
    setSidebarOpen(false);
    onNavigate(path);
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      onNavigate('/');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/35 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed 260px Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={() => handleGo('/dashboard')}
            className="flex items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-b from-[#B91C1C] to-[#7F1D1D] text-white shadow-[0_4px_10px_-2px_rgba(153,27,27,0.35)]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-bold tracking-tight text-slate-950">
              Blood Donation Portal
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleGo(item.path)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#FEF2F2] text-[#991B1B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-950'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#991B1B]' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="rounded-xl bg-[#F8FAFC] px-3.5 py-3">
            <p className="truncate text-sm font-semibold text-slate-900">
              {isHospital && hospital ? hospital.hospitalName : user?.fullName}
            </p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-[#991B1B]">
              {(isAdmin || (isHospital && hospital?.verificationStatus === 'Approved')) && (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{roleLabel}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-[#991B1B] disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">
                {isAdmin ? 'Admin' : isHospital ? 'Hospital' : 'Workspace'}
              </span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <h1 className="truncate font-display text-base font-semibold text-slate-950">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <NotificationBell onNavigate={handleGo} />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">
                {isHospital && hospital ? hospital.hospitalName : user?.fullName}
              </p>
              <p className="font-mono text-xs tabular-nums text-slate-500">
                {isHospital && hospital ? hospital.hospitalId : user?.userId}
              </p>
            </div>
            {isStandardUser ? (
              <button
                type="button"
                onClick={() => handleGo('/requests/new')}
                className="btn-crimson-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                Request Blood
              </button>
            ) : isHospital ? (
              <button
                type="button"
                onClick={() => handleGo('/hospital/requests')}
                className="btn-crimson-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                Assigned Requests
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleGo('/admin/hospitals')}
                className="btn-crimson-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                Hospital Approvals
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
