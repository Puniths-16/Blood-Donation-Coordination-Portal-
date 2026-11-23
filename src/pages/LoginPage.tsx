import { AlertCircle, ArrowLeft, Droplets, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError } from '../lib/api.ts';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

const AUTH_VISUAL = '/src/assets/images/blood_care_emblem_3d_1795107081526.jpg';

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Enter your password.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please enter your registered email address and password.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      onNavigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setFormError('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Dimensional 3D Showcase */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-slate-200 bg-white p-10 lg:col-span-5 lg:flex xl:p-14">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] rounded-md"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-b from-[#B91C1C] to-[#7F1D1D] text-white shadow-[0_4px_12px_-2px_rgba(153,27,27,0.38)]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-950">
              Blood Donation Portal
            </span>
          </button>

          <h1
            className="mt-10 font-display text-3xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Welcome back to your coordination workspace.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Sign in with your registered email and password to manage your profile and access your
            role-protected dashboard.
          </p>
        </div>

        <div className="surface-3d my-8 overflow-hidden rounded-2xl">
          <img
            src={AUTH_VISUAL}
            alt="3D crimson glass droplet emblem suspended inside precision platinum rings"
            referrerPolicy="no-referrer"
            className="h-64 w-full object-cover"
          />
        </div>

        <div className="flex items-start gap-3 text-xs text-slate-500">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" aria-hidden="true" />
          <p>
            Protected session authentication with role-based access enforcement across user,
            hospital, and administrator workspaces.
          </p>
        </div>
      </aside>

      {/* Right Focused Login Form */}
      <main className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#991B1B]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Overview</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="text-sm font-semibold text-[#991B1B] hover:text-[#7F1D1D]"
            >
              Create account
            </button>
          </div>

          <div className="surface-3d rounded-2xl p-7 sm:p-9">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
              Sign In
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Sign in with your User, Hospital, or Administrator email address and password to open
              your role-protected dashboard.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-800">
                  Email Address
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }
                  }}
                  placeholder="name@example.com"
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    fieldErrors.email
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-800"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: '' }));
                      }
                    }}
                    placeholder="Enter your password"
                    className={`w-full rounded-xl border bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                      fieldErrors.password
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-300 focus:border-[#991B1B]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-crimson-3d mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
              </button>
            </form>

            <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              <p>
                New to the portal?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="font-semibold text-[#991B1B] hover:underline"
                >
                  Create a free user account
                </button>
              </p>
              <p>
                Representing a hospital or blood bank?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/register-hospital')}
                  className="font-semibold text-slate-800 hover:text-[#991B1B] hover:underline"
                >
                  Register as a Hospital
                </button>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
