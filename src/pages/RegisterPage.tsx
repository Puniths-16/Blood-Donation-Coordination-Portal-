import { AlertCircle, ArrowLeft, Droplets, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError } from '../lib/api.ts';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

const AUTH_VISUAL = '/src/assets/images/blood_care_emblem_3d_1795107081526.jpg';

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (!/^[+]?[\d\s\-()]{8,20}$/.test(phone.trim())) {
      errors.phone = 'Enter a valid mobile number (8–20 digits/characters).';
    }
    if (location.trim().length < 2) {
      errors.location = 'Enter your city or local area.';
    }
    if (address.trim().length < 5) {
      errors.address = 'Enter your full residential address.';
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Use at least 8 characters with at least one letter and one number.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError('Please correct the highlighted fields to create your account.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        location: location.trim(),
        address: address.trim(),
        password,
        confirmPassword,
      });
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

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Dimensional 3D Brand Showcase */}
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
            One common account for every user.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Register once to access your personal User Dashboard. You can request blood anytime and
            optionally enable a voluntary donor profile later from the same account.
          </p>
        </div>

        <div className="surface-3d my-8 overflow-hidden rounded-2xl">
          <img
            src={AUTH_VISUAL}
            alt="3D crimson glass blood droplet emblem inside precision platinum rings"
            referrerPolicy="no-referrer"
            className="h-64 w-full object-cover"
          />
        </div>

        <div className="flex items-start gap-3 text-xs text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" aria-hidden="true" />
          <p>
            Passwords are encrypted securely before storage. Administrative accounts are strictly
            provisioned separately and cannot be self-registered.
          </p>
        </div>
      </aside>

      {/* Right Focused Registration Form */}
      <main className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-xl">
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
              onClick={() => onNavigate('/login')}
              className="text-sm font-semibold text-[#991B1B] hover:text-[#7F1D1D]"
            >
              Sign in instead
            </button>
          </div>

          <div className="surface-3d rounded-2xl p-7 sm:p-9">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
              Create User Account
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Enter your personal and contact information to set up your portal profile.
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
                <label
                  htmlFor="reg-fullName"
                  className="block text-sm font-medium text-slate-800"
                >
                  Full Name
                </label>
                <input
                  id="reg-fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError('fullName');
                  }}
                  placeholder="Enter your full name"
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    fieldErrors.fullName
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-medium text-slate-800">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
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
                  <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-800">
                    Mobile Number
                  </label>
                  <input
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearFieldError('phone');
                    }}
                    placeholder="+91 98765 43210"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                      fieldErrors.phone
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-300 focus:border-[#991B1B]'
                    }`}
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-location"
                  className="block text-sm font-medium text-slate-800"
                >
                  Location (City / Area)
                </label>
                <input
                  id="reg-location"
                  name="location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    clearFieldError('location');
                  }}
                  placeholder="e.g., Bengaluru - Whitefield"
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    fieldErrors.location
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {fieldErrors.location && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.location}</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-address" className="block text-sm font-medium text-slate-800">
                  Address
                </label>
                <textarea
                  id="reg-address"
                  name="address"
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    clearFieldError('address');
                  }}
                  placeholder="Street, apartment or locality details"
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    fieldErrors.address
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reg-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError('password');
                      }}
                      placeholder="Min 8 chars (letter + number)"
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

                <div>
                  <label
                    htmlFor="reg-confirmPassword"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirmPassword"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    placeholder="Re-enter password"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                      fieldErrors.confirmPassword
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-slate-300 focus:border-[#991B1B]'
                    }`}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-crimson-3d mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
              </button>
            </form>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="font-semibold text-[#991B1B] hover:underline"
                >
                  Sign in here
                </button>
              </p>
              <p>
                Registering a hospital or licensed blood bank?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/register-hospital')}
                  className="font-semibold text-slate-800 hover:text-[#991B1B] hover:underline"
                >
                  Open Hospital Registration
                </button>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
