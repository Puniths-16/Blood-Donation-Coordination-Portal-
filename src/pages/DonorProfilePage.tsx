import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  HeartHandshake,
  PlusCircle,
  RefreshCw,
  Save,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import {
  BLOOD_GROUPS,
  GENDERS,
  formatDate,
  getFreshnessTextClass,
  getTodayDateString,
} from '../lib/clinicalRules.ts';
import type {
  BloodGroup,
  BloodReport,
  DonorMeResponse,
  DonorProfile,
  Gender,
} from '../types/user.ts';

interface DonorProfilePageProps {
  onNavigate: (path: string) => void;
}

export function DonorProfilePage({ onNavigate }: DonorProfilePageProps) {
  const { setIsDonor } = useAuth();
  const [loading, setLoading] = useState(true);
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [latestReport, setLatestReport] = useState<BloodReport | null>(null);
  const [reportCount, setReportCount] = useState(0);

  // Form fields
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [availability, setAvailability] = useState<'available' | 'unavailable'>('available');
  const [donorProfileStatus, setDonorProfileStatus] = useState<'active' | 'inactive'>('active');
  const [additionalInfo, setAdditionalInfo] = useState('');

  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const hydrateFromDonor = useCallback((d: DonorProfile) => {
    setAge(String(d.age));
    setGender(d.gender);
    setBloodGroup(d.bloodGroup);
    setLocation(d.location);
    setAddress(d.address);
    setContactNumber(d.contactNumber);
    setLastDonationDate(d.lastDonationDate ?? '');
    setAvailability(d.availability);
    setDonorProfileStatus(d.donorProfileStatus);
    setAdditionalInfo(d.additionalInfo ?? '');
  }, []);

  const loadDonor = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DonorMeResponse>('/api/donor/me');
      setIsDonor(data.isDonor);
      setDonor(data.donor);
      setLatestReport(data.latestReport);
      setReportCount(data.reports.length);
      if (data.donor) {
        hydrateFromDonor(data.donor);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donor profile.');
    } finally {
      setLoading(false);
    }
  }, [hydrateFromDonor, setIsDonor]);

  useEffect(() => {
    void loadDonor();
  }, [loadDonor]);

  const handleQuickToggle = async () => {
    if (!donor || toggling) return;
    const next = donor.availability === 'available' ? 'unavailable' : 'available';
    setToggling(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const data = await apiRequest<DonorMeResponse>('/api/donor/availability', {
        method: 'PATCH',
        body: { availability: next },
      });
      if (data.donor) {
        setDonor(data.donor);
        setAvailability(data.donor.availability);
        setLatestReport(data.latestReport);
      }
      setSuccessMessage(data.message ?? 'Donor availability updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle availability.');
    } finally {
      setToggling(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMessage(null);
    setFieldErrors({});

    try {
      const data = await apiRequest<DonorMeResponse>('/api/donor/profile', {
        method: 'PUT',
        body: {
          age: Number(age),
          gender,
          bloodGroup,
          location: location.trim(),
          address: address.trim(),
          contactNumber: contactNumber.trim(),
          lastDonationDate: lastDonationDate.trim() || null,
          availability,
          donorProfileStatus,
          additionalInfo: additionalInfo.trim() || null,
        },
      });
      if (data.donor) {
        setDonor(data.donor);
        hydrateFromDonor(data.donor);
      }
      setLatestReport(data.latestReport);
      setSuccessMessage(data.message ?? 'Donor profile updated successfully.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to update donor profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <WorkspaceLayout currentPath="/donor" pageTitle="Donor Profile" onNavigate={onNavigate}>
        <div className="surface-3d h-64 animate-pulse rounded-2xl p-8" aria-hidden="true" />
      </WorkspaceLayout>
    );
  }

  if (!donor) {
    return (
      <WorkspaceLayout currentPath="/donor" pageTitle="Donor Profile" onNavigate={onNavigate}>
        <section className="surface-3d mx-auto max-w-2xl rounded-2xl p-8 text-center">
          <HeartHandshake className="mx-auto h-10 w-10 text-[#991B1B]" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-950">
            Donor Profile Not Created Yet
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Becoming a donor is optional. Enroll on your existing account with your blood group and
            a recent blood report whenever you wish to volunteer.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/donor/register')}
            className="btn-crimson-3d mt-6 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            Become a Voluntary Donor
          </button>
        </section>
      </WorkspaceLayout>
    );
  }

  const today = getTodayDateString();

  return (
    <WorkspaceLayout currentPath="/donor" pageTitle="Donor Profile" onNavigate={onNavigate}>
      {/* Top Donor Summary Banner */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-mono font-semibold text-slate-800">{donor.donorId}</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-bold text-[#991B1B]">
                Blood Group {donor.bloodGroup}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-semibold ${
                  donor.donorProfileStatus === 'active' ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                {donor.donorProfileStatus === 'active' ? 'Donor Profile Active' : 'Profile Paused'}
              </span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950">
              Voluntary Donor Coordination Profile
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Keep your availability, contact number, and blood reports up to date. You can also
              create blood requests for yourself or family members at any time.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleQuickToggle}
              disabled={toggling}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${
                donor.availability === 'available' ? 'btn-secondary-3d' : 'btn-crimson-3d'
              }`}
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {toggling
                  ? 'Updating...'
                  : donor.availability === 'available'
                    ? 'Available · Mark Unavailable'
                    : 'Unavailable · Mark Available'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/donor/reports')}
              className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              <span>Blood Reports ({reportCount})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Freshness Alert */}
      {latestReport &&
        (latestReport.freshnessStatus === 'Renewal Reminder' ||
          latestReport.freshnessStatus === 'Outdated') && (
          <div
            role="alert"
            className={`mt-6 flex flex-col justify-between gap-4 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center ${
              latestReport.freshnessStatus === 'Outdated'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">
                  Latest Report: {latestReport.freshnessStatus} ({latestReport.reportAge} days old)
                </p>
                <p className="mt-0.5 text-sm">{latestReport.noticeMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/donor/reports')}
              className="btn-crimson-3d shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Upload Fresh Report
            </button>
          </div>
        )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDonor}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reload</span>
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editable Donor Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-8"
          noValidate
        >
          <div className="border-b border-slate-200 pb-4">
            <h3 className="font-display text-lg font-semibold text-slate-950">
              Update Donor Details
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Editing your donor details preserves all previously uploaded blood reports
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-age" className="block text-xs font-semibold text-slate-700">
                Age
              </label>
              <input
                id="edit-age"
                type="number"
                min={18}
                max={85}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.age && <p className="mt-1 text-xs text-red-600">{fieldErrors.age}</p>}
            </div>

            <div>
              <label htmlFor="edit-gender" className="block text-xs font-semibold text-slate-700">
                Gender
              </label>
              <select
                id="edit-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              >
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-bg" className="block text-xs font-semibold text-slate-700">
                Blood Group
              </label>
              <select
                id="edit-bg"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-location" className="block text-xs font-semibold text-slate-700">
                Current Location
              </label>
              <input
                id="edit-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.location && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.location}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-phone" className="block text-xs font-semibold text-slate-700">
                Contact Number
              </label>
              <input
                id="edit-phone"
                type="tel"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.contactNumber && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.contactNumber}</p>
              )}
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="edit-address" className="block text-xs font-semibold text-slate-700">
              Address / Area
            </label>
            <input
              id="edit-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
            />
            {fieldErrors.address && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-last-don" className="block text-xs font-semibold text-slate-700">
                Last Donation Date
              </label>
              <input
                id="edit-last-don"
                type="date"
                max={today}
                value={lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.lastDonationDate && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.lastDonationDate}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-avail" className="block text-xs font-semibold text-slate-700">
                Availability
              </label>
              <select
                id="edit-avail"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as 'available' | 'unavailable')}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              >
                <option value="available">Available</option>
                <option value="unavailable">Not Available</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-status" className="block text-xs font-semibold text-slate-700">
                Donor Profile Status
              </label>
              <select
                id="edit-status"
                value={donorProfileStatus}
                onChange={(e) => setDonorProfileStatus(e.target.value as 'active' | 'inactive')}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive (Paused)</option>
              </select>
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="edit-info" className="block text-xs font-semibold text-slate-700">
              Additional Information
            </label>
            <textarea
              id="edit-info"
              rows={3}
              maxLength={500}
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
            />
          </div>

          <div className="mt-6 flex justify-end border-t border-slate-200 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving Changes...' : 'Save Donor Profile'}</span>
            </button>
          </div>
        </form>

        {/* Right Side: Report Status & Dual-Role Request Access */}
        <div className="space-y-6 lg:col-span-4">
          <div className="surface-3d rounded-2xl p-6">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3.5">
              <FileCheck2 className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-slate-950">
                Latest Blood Report
              </h3>
            </div>

            {latestReport ? (
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Freshness Status</dt>
                  <dd className={`font-semibold ${getFreshnessTextClass(latestReport.freshnessStatus)}`}>
                    {latestReport.freshnessStatus}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Blood Test Date</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatDate(latestReport.bloodTestDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Upload Date</dt>
                  <dd className="font-mono tabular-nums text-slate-700">
                    {formatDate(latestReport.uploadDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Report Age</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {latestReport.reportAge} {latestReport.reportAge === 1 ? 'day' : 'days'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Hospital Review</dt>
                  <dd className="font-medium text-slate-800">
                    {latestReport.hospitalVerificationStatus}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-xs text-slate-500">No blood report uploaded yet.</p>
            )}

            <button
              type="button"
              onClick={() => onNavigate('/donor/reports')}
              className="btn-secondary-3d mt-5 w-full rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Open Blood Report Archive &amp; Upload
            </button>
          </div>

          <div className="surface-3d rounded-2xl p-6">
            <h3 className="font-display text-base font-semibold text-slate-950">
              Need Blood for Yourself or Family?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Voluntary donors share the same unified user account and can submit, edit, and track
              blood requests at any time without switching accounts.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/requests/new')}
              className="btn-crimson-3d mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Create Blood Request</span>
            </button>
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
