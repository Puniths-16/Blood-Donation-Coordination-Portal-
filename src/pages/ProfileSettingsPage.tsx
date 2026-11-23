import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Save } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import type { ProfileResponse } from '../types/user.ts';

interface ProfileSettingsPageProps {
  onNavigate: (path: string) => void;
}

export function ProfileSettingsPage({ onNavigate }: ProfileSettingsPageProps) {
  const { user, setUser } = useAuth();

  // Personal Profile State
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [location, setLocation] = useState(user?.location ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<Record<string, string>>({});

  // Password Update State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone);
      setLocation(user.location);
      setAddress(user.address);
    }
  }, [user]);

  if (!user) return null;

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSuccess(null);
    setProfileError(null);

    const errors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!/^[+]?[\d\s\-()]{8,20}$/.test(phone.trim())) {
      errors.phone = 'Enter a valid mobile number (8–20 digits/characters).';
    }
    if (location.trim().length < 2) {
      errors.location = 'Location / area must be at least 2 characters.';
    }
    if (address.trim().length < 5) {
      errors.address = 'Address must be at least 5 characters.';
    }

    if (Object.keys(errors).length > 0) {
      setProfileFieldErrors(errors);
      setProfileError('Please review the highlighted profile fields.');
      return;
    }

    setProfileFieldErrors({});
    setProfileSaving(true);

    try {
      const response = await apiRequest<ProfileResponse>('/api/profile', {
        method: 'PUT',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          location: location.trim(),
          address: address.trim(),
        },
      });
      setUser(response.user);
      setProfileSuccess(response.message || 'Profile details updated successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setProfileError(err.message);
        if (err.fieldErrors) setProfileFieldErrors(err.fieldErrors);
      } else {
        setProfileError('Unable to save profile changes. Please try again.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);

    const errors: Record<string, string> = {};
    if (!currentPassword) {
      errors.currentPassword = 'Enter your current password.';
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      errors.newPassword = 'Use at least 8 characters with at least one letter and one number.';
    }
    if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'New passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setPasswordFieldErrors(errors);
      setPasswordError('Please correct the highlighted password fields.');
      return;
    }

    setPasswordFieldErrors({});
    setPasswordSaving(true);

    try {
      const response = await apiRequest<{ message: string }>('/api/profile/password', {
        method: 'PUT',
        body: { currentPassword, newPassword, confirmPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(response.message || 'Password updated successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setPasswordError(err.message);
        if (err.fieldErrors) setPasswordFieldErrors(err.fieldErrors);
      } else {
        setPasswordError('Unable to update password. Please try again.');
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <WorkspaceLayout
      currentPath="/profile"
      pageTitle="Profile Settings"
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Personal Information Form */}
        <section className="surface-3d rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <div className="border-b border-slate-200 pb-4">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-950">
              Personal Profile Information
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Update your contact details and location. Changes persist immediately to your account.
            </p>
          </div>

          {profileSuccess && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{profileSuccess}</span>
            </div>
          )}

          {profileError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleProfileSave} noValidate className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Account ID</label>
                <input
                  type="text"
                  value={user.userId}
                  disabled
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Email Address</label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-fullName" className="block text-sm font-medium text-slate-800">
                Full Name
              </label>
              <input
                id="prof-fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileSuccess(null);
                  if (profileFieldErrors.fullName) {
                    setProfileFieldErrors((prev) => ({ ...prev, fullName: '' }));
                  }
                }}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                  profileFieldErrors.fullName
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300 focus:border-[#991B1B]'
                }`}
              />
              {profileFieldErrors.fullName && (
                <p className="mt-1 text-xs text-red-600">{profileFieldErrors.fullName}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-phone" className="block text-sm font-medium text-slate-800">
                  Mobile Number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setProfileSuccess(null);
                    if (profileFieldErrors.phone) {
                      setProfileFieldErrors((prev) => ({ ...prev, phone: '' }));
                    }
                  }}
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    profileFieldErrors.phone
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {profileFieldErrors.phone && (
                  <p className="mt-1 text-xs text-red-600">{profileFieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prof-location"
                  className="block text-sm font-medium text-slate-800"
                >
                  Location (City / Area)
                </label>
                <input
                  id="prof-location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setProfileSuccess(null);
                    if (profileFieldErrors.location) {
                      setProfileFieldErrors((prev) => ({ ...prev, location: '' }));
                    }
                  }}
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                    profileFieldErrors.location
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#991B1B]'
                  }`}
                />
                {profileFieldErrors.location && (
                  <p className="mt-1 text-xs text-red-600">{profileFieldErrors.location}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="prof-address" className="block text-sm font-medium text-slate-800">
                Residential Address
              </label>
              <textarea
                id="prof-address"
                rows={3}
                required
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setProfileSuccess(null);
                  if (profileFieldErrors.address) {
                    setProfileFieldErrors((prev) => ({ ...prev, address: '' }));
                  }
                }}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                  profileFieldErrors.address
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300 focus:border-[#991B1B]'
                }`}
              />
              {profileFieldErrors.address && (
                <p className="mt-1 text-xs text-red-600">{profileFieldErrors.address}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={profileSaving}
                className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-65"
              >
                {profileSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{profileSaving ? 'Saving Changes...' : 'Save Profile Changes'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFullName(user.fullName);
                  setPhone(user.phone);
                  setLocation(user.location);
                  setAddress(user.address);
                  setProfileError(null);
                  setProfileSuccess(null);
                  setProfileFieldErrors({});
                }}
                className="btn-secondary-3d rounded-xl px-4 py-2.5 text-sm font-semibold"
              >
                Reset
              </button>
            </div>
          </form>
        </section>

        {/* Change Password Panel */}
        <section id="security" className="surface-3d rounded-2xl p-6 sm:p-8 lg:col-span-5">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
            <KeyRound className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-950">
                Change Password
              </h2>
              <p className="text-xs text-slate-500">Verify your current password to set a new one.</p>
            </div>
          </div>

          {passwordSuccess && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="sec-current"
                className="block text-sm font-medium text-slate-800"
              >
                Current Password
              </label>
              <input
                id="sec-current"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPasswordSuccess(null);
                  if (passwordFieldErrors.currentPassword) {
                    setPasswordFieldErrors((prev) => ({ ...prev, currentPassword: '' }));
                  }
                }}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                  passwordFieldErrors.currentPassword
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300 focus:border-[#991B1B]'
                }`}
              />
              {passwordFieldErrors.currentPassword && (
                <p className="mt-1 text-xs text-red-600">{passwordFieldErrors.currentPassword}</p>
              )}
            </div>

            <div>
              <label htmlFor="sec-new" className="block text-sm font-medium text-slate-800">
                New Password
              </label>
              <input
                id="sec-new"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordSuccess(null);
                  if (passwordFieldErrors.newPassword) {
                    setPasswordFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                  }
                }}
                placeholder="Min 8 chars with letter and number"
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                  passwordFieldErrors.newPassword
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300 focus:border-[#991B1B]'
                }`}
              />
              {passwordFieldErrors.newPassword && (
                <p className="mt-1 text-xs text-red-600">{passwordFieldErrors.newPassword}</p>
              )}
            </div>

            <div>
              <label htmlFor="sec-confirm" className="block text-sm font-medium text-slate-800">
                Confirm New Password
              </label>
              <input
                id="sec-confirm"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setPasswordSuccess(null);
                  if (passwordFieldErrors.confirmPassword) {
                    setPasswordFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                  }
                }}
                className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#991B1B]/25 ${
                  passwordFieldErrors.confirmPassword
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300 focus:border-[#991B1B]'
                }`}
              />
              {passwordFieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-red-600">{passwordFieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPasswords ? 'Hide passwords' : 'Show passwords'}</span>
            </button>

            <button
              type="submit"
              disabled={passwordSaving}
              className="btn-secondary-3d mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-65"
            >
              {passwordSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{passwordSaving ? 'Updating Password...' : 'Update Password'}</span>
            </button>
          </form>
        </section>
      </div>
    </WorkspaceLayout>
  );
}
