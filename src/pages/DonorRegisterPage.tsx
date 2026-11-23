import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileUp,
  HeartHandshake,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import {
  BLOOD_GROUPS,
  GENDERS,
  formatFileSize,
  getFreshnessTextClass,
  getTodayDateString,
  previewReportFreshness,
} from '../lib/clinicalRules.ts';
import type { BloodGroup, DonorMeResponse, Gender } from '../types/user.ts';

interface DonorRegisterPageProps {
  onNavigate: (path: string) => void;
}

const ACCEPTED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function DonorRegisterPage({ onNavigate }: DonorRegisterPageProps) {
  const { user, isDonor, setIsDonor } = useAuth();

  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [location, setLocation] = useState(user?.location ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [contactNumber, setContactNumber] = useState(user?.phone ?? '');
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [availability, setAvailability] = useState<'available' | 'unavailable'>('available');
  const [bloodTestDate, setBloodTestDate] = useState('');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [additionalInfo, setAdditionalInfo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const freshnessPreview = useMemo(() => {
    if (!bloodTestDate) return null;
    return previewReportFreshness(bloodTestDate);
  }, [bloodTestDate]);

  if (!user) return null;

  if (isDonor) {
    return (
      <WorkspaceLayout
        currentPath="/donor/register"
        pageTitle="Become a Donor"
        onNavigate={onNavigate}
      >
        <section className="surface-3d mx-auto max-w-2xl rounded-2xl p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-950">
            You Are Already Enrolled as a Voluntary Donor
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Your donor profile and blood report archive are already linked to this user account.
            Manage your availability or upload a newly tested blood report anytime.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/donor')}
              className="btn-crimson-3d rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Open Donor Profile
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/donor/reports')}
              className="btn-secondary-3d rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Manage Blood Reports
            </button>
          </div>
        </section>
      </WorkspaceLayout>
    );
  }

  const clearFieldError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    clearFieldError('bloodReport');

    if (!file) {
      setReportFile(null);
      return;
    }

    if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
      setReportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        bloodReport: 'Only PDF, JPEG, or PNG blood report files are allowed.',
      }));
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setReportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        bloodReport: 'Blood report file size must not exceed 5 MB.',
      }));
      return;
    }

    setReportFile(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 85) {
      nextErrors.age = 'Please enter a valid age between 18 and 85.';
    }
    if (!gender) nextErrors.gender = 'Please select a gender option.';
    if (!bloodGroup) nextErrors.bloodGroup = 'Please select your blood group.';
    if (!location.trim()) nextErrors.location = 'Please enter your current city or area.';
    if (address.trim().length < 5) nextErrors.address = 'Please enter your address or area.';
    if (!contactNumber.trim()) nextErrors.contactNumber = 'Please enter a valid contact number.';
    if (!bloodTestDate) {
      nextErrors.bloodTestDate = 'Blood test date is compulsory.';
    } else if (freshnessPreview?.isFuture) {
      nextErrors.bloodTestDate = 'Blood test date cannot be in the future.';
    }
    if (!reportFile) {
      nextErrors.bloodReport = 'Blood report upload (PDF, JPEG, or PNG) is compulsory.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Please review the highlighted donor registration fields.');
      return;
    }

    const formData = new FormData();
    formData.append('age', String(parsedAge));
    formData.append('gender', gender);
    formData.append('bloodGroup', bloodGroup);
    formData.append('location', location.trim());
    formData.append('address', address.trim());
    formData.append('contactNumber', contactNumber.trim());
    if (lastDonationDate.trim()) {
      formData.append('lastDonationDate', lastDonationDate.trim());
    }
    formData.append('availability', availability);
    formData.append('bloodTestDate', bloodTestDate.trim());
    if (additionalInfo.trim()) {
      formData.append('additionalInfo', additionalInfo.trim());
    }
    formData.append('bloodReport', reportFile!);

    setSubmitting(true);
    try {
      await apiRequest<DonorMeResponse>('/api/donor/register', {
        method: 'POST',
        body: formData,
      });
      setIsDonor(true);
      onNavigate('/donor');
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Unable to complete donor registration. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const today = getTodayDateString();

  return (
    <WorkspaceLayout
      currentPath="/donor/register"
      pageTitle="Become a Voluntary Donor"
      onNavigate={onNavigate}
    >
      <div className="mx-auto max-w-4xl">
        {/* Header Card */}
        <section className="surface-3d rounded-2xl p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#991B1B]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
                Optional Donor Enrollment
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Enroll as a voluntary donor directly on your existing user account (
                <span className="font-mono text-xs text-slate-800">{user.email}</span>). You do not
                need a separate account, and you will continue to have full access to submit blood
                requests whenever needed.
              </p>
            </div>
          </div>
        </section>

        {/* Medical Scope & Freshness Policy Notice */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#991B1B]" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-900">
                Project-Defined Document Freshness &amp; Clinical Scope Notice
              </p>
              <p className="mt-1">
                Uploading a recent blood report with its exact <strong>blood test date</strong> is
                compulsory for donor registration. Document freshness is calculated from the blood
                test date: <strong className="text-emerald-700">0–14 days (Recent)</strong>,{' '}
                <strong className="text-amber-700">15–20 days (Renewal Reminder)</strong>, and{' '}
                <strong className="text-red-700">21+ days (Outdated)</strong>. These are
                project-defined administrative document freshness rules—this portal does not perform
                medical diagnosis or declare medical eligibility. Qualified hospital and blood bank
                staff handle all clinical screening and report review.
              </p>
            </div>
          </div>
        </section>

        {formError && (
          <div
            role="alert"
            className="mt-6 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="surface-3d mt-6 rounded-2xl p-6 sm:p-8" noValidate>
          {/* Section 1: Donor Identity & Blood Group */}
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950">
              1. Donor Profile Details
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Required fields for regional blood donation coordination
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="donor-age" className="block text-xs font-semibold text-slate-700">
                  Age <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="donor-age"
                  type="number"
                  min={18}
                  max={85}
                  value={age}
                  onChange={(e) => {
                    setAge(e.target.value);
                    clearFieldError('age');
                  }}
                  placeholder="e.g. 24"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.age && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.age}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-gender"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Gender <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  id="donor-gender"
                  value={gender}
                  onChange={(e) => {
                    setGender(e.target.value as Gender);
                    clearFieldError('gender');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                >
                  <option value="">Select gender</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                {fieldErrors.gender && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.gender}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-blood-group"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Blood Group <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  id="donor-blood-group"
                  value={bloodGroup}
                  onChange={(e) => {
                    setBloodGroup(e.target.value as BloodGroup);
                    clearFieldError('bloodGroup');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                >
                  <option value="">Select blood group</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
                {fieldErrors.bloodGroup && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.bloodGroup}</p>
                )}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="donor-location"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Current City / Location <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="donor-location"
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    clearFieldError('location');
                  }}
                  placeholder="e.g. Bengaluru"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.location && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.location}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-contact"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Contact Number <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="donor-contact"
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => {
                    setContactNumber(e.target.value);
                    clearFieldError('contactNumber');
                  }}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.contactNumber && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.contactNumber}</p>
                )}
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="donor-address" className="block text-xs font-semibold text-slate-700">
                Address / Locality <span className="text-[#991B1B]">*</span>
              </label>
              <input
                id="donor-address"
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  clearFieldError('address');
                }}
                placeholder="Street, neighborhood, landmark"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
              )}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="donor-last-donation"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Last Donation Date <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="donor-last-donation"
                  type="date"
                  max={today}
                  value={lastDonationDate}
                  onChange={(e) => {
                    setLastDonationDate(e.target.value);
                    clearFieldError('lastDonationDate');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.lastDonationDate && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.lastDonationDate}</p>
                )}
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Current Availability Status <span className="text-[#991B1B]">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAvailability('available')}
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      availability === 'available'
                        ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Available
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvailability('unavailable')}
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      availability === 'unavailable'
                        ? 'border-slate-900 bg-slate-100 text-slate-950'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Not Available
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Compulsory Blood Report Upload */}
          <div className="mt-8 border-t border-slate-200 pt-7">
            <h3 className="font-display text-base font-semibold text-slate-950">
              2. Compulsory Blood Report &amp; Test Date
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Stored privately and restricted to you, authorized hospital reviewers, and portal
              administrators
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="donor-test-date"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Blood Test Date (Printed on Report) <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="donor-test-date"
                  type="date"
                  max={today}
                  value={bloodTestDate}
                  onChange={(e) => {
                    setBloodTestDate(e.target.value);
                    clearFieldError('bloodTestDate');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.bloodTestDate && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.bloodTestDate}</p>
                )}

                {freshnessPreview && !freshnessPreview.isFuture && (
                  <div
                    className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      freshnessPreview.freshnessStatus === 'Outdated'
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : freshnessPreview.freshnessStatus === 'Renewal Reminder'
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    <p className="font-semibold">
                      Freshness Preview:{' '}
                      <span className={getFreshnessTextClass(freshnessPreview.freshnessStatus)}>
                        {freshnessPreview.freshnessStatus}
                      </span>{' '}
                      <span className="font-mono tabular-nums">
                        ({freshnessPreview.reportAge}{' '}
                        {freshnessPreview.reportAge === 1 ? 'day' : 'days'} old)
                      </span>
                    </p>
                    {freshnessPreview.noticeMessage ? (
                      <p className="mt-1 flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{freshnessPreview.noticeMessage}</span>
                      </p>
                    ) : (
                      <p className="mt-1 flex items-start gap-1.5">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Within the 0–14 day project-defined recent document window.</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-report-file"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Blood Report Document (PDF, JPG, PNG · Max 5 MB){' '}
                  <span className="text-[#991B1B]">*</span>
                </label>
                <label
                  htmlFor="donor-report-file"
                  className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-5 text-center transition-colors hover:border-[#991B1B]/60 hover:bg-red-50/30"
                >
                  <FileUp className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                  <span className="mt-2 text-xs font-semibold text-slate-900">
                    {reportFile ? reportFile.name : 'Choose Blood Report File'}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-500">
                    {reportFile
                      ? `${formatFileSize(reportFile.size)} · Ready to upload privately`
                      : 'PDF, JPEG, or PNG up to 5 MB'}
                  </span>
                  <input
                    id="donor-report-file"
                    type="file"
                    accept=".pdf,image/jpeg,image/png"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                {fieldErrors.bloodReport && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.bloodReport}</p>
                )}
              </div>
            </div>

            <div className="mt-5">
              <label
                htmlFor="donor-additional-info"
                className="block text-xs font-semibold text-slate-700"
              >
                Additional Information{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <textarea
                id="donor-additional-info"
                rows={3}
                maxLength={500}
                value={additionalInfo}
                onChange={(e) => {
                  setAdditionalInfo(e.target.value);
                  clearFieldError('additionalInfo');
                }}
                placeholder="Preferred donation hours, nearby hospital familiarity, or coordination notes..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
              />
              {fieldErrors.additionalInfo && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.additionalInfo}</p>
              )}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-6">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="btn-secondary-3d rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              <span>{submitting ? 'Enrolling & Uploading...' : 'Complete Donor Enrollment'}</span>
            </button>
          </div>
        </form>
      </div>
    </WorkspaceLayout>
  );
}
