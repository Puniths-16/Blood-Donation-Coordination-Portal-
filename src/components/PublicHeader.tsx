import { Droplets, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';

export type PublicRoute = '/' | '/about' | '/login' | '/register';

interface PublicHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function PublicHeader({ currentPath, onNavigate }: PublicHeaderProps) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const scrollToWorkflow = () => {
    setMobileOpen(false);
    if (currentPath !== '/') {
      onNavigate('/');
      window.setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => go('/')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] focus-visible:ring-offset-2 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-b from-[#B91C1C] to-[#7F1D1D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_10px_-2px_rgba(153,27,27,0.35)]">
            <Droplets className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            Blood Donation Portal
          </span>
        </button>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
        >
          <button
            type="button"
            onClick={() => go('/')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#991B1B] ${
              currentPath === '/' ? 'text-slate-950 underline decoration-[#991B1B] decoration-2 underline-offset-8' : ''
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={scrollToWorkflow}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#991B1B]"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => go('/about')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#991B1B] ${
              currentPath === '/about'
                ? 'text-slate-950 underline decoration-[#991B1B] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            About
          </button>
          <button
            type="button"
            onClick={() => go(user ? '/dashboard' : '/login')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#991B1B] ${
              currentPath === '/login'
                ? 'text-slate-950 underline decoration-[#991B1B] decoration-2 underline-offset-8'
                : ''
            }`}
          >
            {user ? 'Dashboard' : 'Sign In'}
          </button>
        </nav>

        {/* Zone 3: Single primary CTA */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => go(user ? '/dashboard' : '/register')}
            className="btn-crimson-3d hidden whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] focus-visible:ring-offset-2 sm:inline-flex"
          >
            {user ? 'Open Workspace' : 'Create Account'}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-6 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <button
              type="button"
              onClick={() => go('/')}
              className="py-1.5 text-left hover:text-[#991B1B]"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={scrollToWorkflow}
              className="py-1.5 text-left hover:text-[#991B1B]"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => go('/about')}
              className="py-1.5 text-left hover:text-[#991B1B]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => go(user ? '/dashboard' : '/login')}
              className="py-1.5 text-left hover:text-[#991B1B]"
            >
              {user ? 'Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => go(user ? '/dashboard' : '/register')}
              className="btn-crimson-3d mt-2 w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold"
            >
              {user ? 'Open Workspace' : 'Create Account'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
