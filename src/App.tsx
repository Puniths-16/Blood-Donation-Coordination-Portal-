import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { AdminHospitalsPage } from './pages/AdminHospitalsPage.tsx';
import { AdminRequestsPage } from './pages/AdminRequestsPage.tsx';
import { AdminUsersPage } from './pages/AdminUsersPage.tsx';
import { BloodReportsPage } from './pages/BloodReportsPage.tsx';
import { BloodRequestFormPage } from './pages/BloodRequestFormPage.tsx';
import { DonorDonationsPage } from './pages/DonorDonationsPage.tsx';
import { DonorInvitationsPage } from './pages/DonorInvitationsPage.tsx';
import { DonorProfilePage } from './pages/DonorProfilePage.tsx';
import { DonorRegisterPage } from './pages/DonorRegisterPage.tsx';
import { HospitalBloodReportsPage } from './pages/HospitalBloodReportsPage.tsx';
import { HospitalDashboardPage } from './pages/HospitalDashboardPage.tsx';
import { HospitalDonationsPage } from './pages/HospitalDonationsPage.tsx';
import { HospitalPendingGatePage } from './pages/HospitalPendingGatePage.tsx';
import { HospitalRegisterPage } from './pages/HospitalRegisterPage.tsx';
import { HospitalRequestsPage } from './pages/HospitalRequestsPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MyRequestsPage } from './pages/MyRequestsPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { UserDashboardPage } from './pages/UserDashboardPage.tsx';

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

const PROTECTED_ROUTES = new Set([
  '/dashboard',
  '/profile',
  '/notifications',
  '/donor/register',
  '/donor',
  '/donor/reports',
  '/donor/invitations',
  '/donor/donations',
  '/requests/new',
  '/requests',
  '/hospital/requests',
  '/hospital/reports',
  '/hospital/donations',
  '/admin/hospitals',
  '/admin/users',
  '/admin/requests',
  '/admin/analytics',
]);

const GUEST_ONLY_ROUTES = new Set(['/login', '/register', '/register-hospital']);

const STANDARD_USER_ONLY_ROUTES = new Set([
  '/donor/register',
  '/donor',
  '/donor/reports',
  '/donor/invitations',
  '/donor/donations',
  '/requests/new',
  '/requests',
]);

const HOSPITAL_ONLY_ROUTES = new Set([
  '/hospital/requests',
  '/hospital/reports',
  '/hospital/donations',
]);
const ADMIN_ONLY_ROUTES = new Set([
  '/admin/hospitals',
  '/admin/users',
  '/admin/requests',
  '/admin/analytics',
]);

function AppRouter() {
  const { user, hospital, loading } = useAuth();
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));

  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (normalized !== normalizePath(window.location.pathname)) {
      window.history.pushState({}, '', normalized);
    }
    setPath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Protected, Role-scoped & Guest-only Route Guards
  useEffect(() => {
    if (loading) return;

    if (PROTECTED_ROUTES.has(path) && !user) {
      navigate('/login');
    } else if (GUEST_ONLY_ROUTES.has(path) && user) {
      navigate('/dashboard');
    } else if (user) {
      if (STANDARD_USER_ONLY_ROUTES.has(path) && user.role !== 'user') {
        navigate('/dashboard');
      } else if (HOSPITAL_ONLY_ROUTES.has(path) && user.role !== 'hospital') {
        navigate('/dashboard');
      } else if (ADMIN_ONLY_ROUTES.has(path) && user.role !== 'admin') {
        navigate('/dashboard');
      }
    }
  }, [loading, path, user, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-6 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-[#991B1B]" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-700">
          Loading Blood Donation Coordination Portal...
        </p>
      </div>
    );
  }

  const isApprovedHospital =
    user?.role === 'hospital' && hospital?.verificationStatus === 'Approved';

  const renderRoleDashboard = () => {
    if (!user) return <LoginPage onNavigate={navigate} />;
    if (user.role === 'admin') return <AdminDashboardPage onNavigate={navigate} />;
    if (user.role === 'hospital') {
      return isApprovedHospital ? (
        <HospitalDashboardPage onNavigate={navigate} />
      ) : (
        <HospitalPendingGatePage onNavigate={navigate} />
      );
    }
    return <UserDashboardPage onNavigate={navigate} />;
  };

  switch (path) {
    case '/':
      return <LandingPage onNavigate={navigate} />;
    case '/about':
      return <AboutPage onNavigate={navigate} />;
    case '/register':
      return user ? renderRoleDashboard() : <RegisterPage onNavigate={navigate} />;
    case '/register-hospital':
      return user ? renderRoleDashboard() : <HospitalRegisterPage onNavigate={navigate} />;
    case '/login':
      return user ? renderRoleDashboard() : <LoginPage onNavigate={navigate} />;
    case '/dashboard':
      return renderRoleDashboard();
    case '/profile':
      if (!user) return <LoginPage onNavigate={navigate} />;
      if (user.role === 'hospital' && !isApprovedHospital) {
        return <HospitalPendingGatePage onNavigate={navigate} />;
      }
      return <ProfileSettingsPage onNavigate={navigate} />;
    case '/notifications':
      if (!user) return <LoginPage onNavigate={navigate} />;
      if (user.role === 'hospital' && !isApprovedHospital) {
        return <HospitalPendingGatePage onNavigate={navigate} />;
      }
      return <NotificationsPage onNavigate={navigate} />;

    // Standard User & Donor Routes (Increment 2 & 4)
    case '/donor/register':
      return user?.role === 'user' ? (
        <DonorRegisterPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/donor':
      return user?.role === 'user' ? (
        <DonorProfilePage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/donor/reports':
      return user?.role === 'user' ? (
        <BloodReportsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/donor/invitations':
      return user?.role === 'user' ? (
        <DonorInvitationsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/donor/donations':
      return user?.role === 'user' ? (
        <DonorDonationsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/requests/new':
      return user?.role === 'user' ? (
        <BloodRequestFormPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/requests':
      return user?.role === 'user' ? (
        <MyRequestsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );

    // Verified Hospital Routes (Increment 3, 4 & 5)
    case '/hospital/requests':
      return isApprovedHospital ? (
        <HospitalRequestsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/hospital/reports':
      return isApprovedHospital ? (
        <HospitalBloodReportsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/hospital/donations':
      return isApprovedHospital ? (
        <HospitalDonationsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );

    // Protected Admin Routes (Increment 3 & 5)
    case '/admin/hospitals':
      return user?.role === 'admin' ? (
        <AdminHospitalsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/admin/users':
      return user?.role === 'admin' ? (
        <AdminUsersPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/admin/requests':
      return user?.role === 'admin' ? (
        <AdminRequestsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );
    case '/admin/analytics':
      return user?.role === 'admin' ? (
        <AdminAnalyticsPage onNavigate={navigate} />
      ) : (
        renderRoleDashboard()
      );

    default:
      return <LandingPage onNavigate={navigate} />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
