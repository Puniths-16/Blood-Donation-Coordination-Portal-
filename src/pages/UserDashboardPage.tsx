import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  HeartHandshake,
  KeyRound,
  MailCheck,
  MapPin,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatDate,
  getFreshnessTextClass,
  getPriorityTextClass,
} from '../lib/clinicalRules.ts';
import type {
  AccountSummary,
  BloodRequest,
  DonorMeResponse,
  ProfileResponse,
} from '../types/user.ts';

interface UserDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function UserDashboardPage({ onNavigate }: UserDashboardPageProps) {
  const { user, setUser, setIsDonor } = useAuth();
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [recentRequests, setRecentRequests] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [toggleFeedback, setToggleFeedback] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ProfileResponse>('/api/profile');
      setUser(data.user);
      setSummary(data.summary);
      setIsDonor(Boolean(data.summary.isDonor));

      if (data.user.role === 'user') {
        const reqData = await apiRequest<{ requests: BloodRequest[] }>('/api/requests/mine');
        setRecentRequests(reqData.requests.slice(0, 4));
      } else {
        setRecentRequests([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your dashboard details.');
    } finally {
      setLoading(false);
    }
  }, [setUser, setIsDonor]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const completeness = summary?.profileCompleteness ?? 100;
  const isDonor = Boolean(summary?.isDonor);
  const donor = summary?.donorSummary?.donor ?? null;
  const latestReport = summary?.donorSummary?.latestReport ?? null;
  const pendingInvitationsCount = summary?.donorSummary?.pendingInvitationsCount ?? 0;

  const handleToggleAvailability = async () => {
    if (!donor || togglingAvailability) return;
    const nextAvailability = donor.availability === 'available' ? 'unavailable' : 'available';
    setTogglingAvailability(true);
    setToggleFeedback(null);
    setError(null);
    try {
      const updated = await apiRequest<DonorMeResponse>('/api/donor/availability', {
        method: 'PATCH',
        body: { availability: nextAvailability },
      });
      if (updated.donor) {
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                donorSummary: {
                  donor: updated.donor!,
                  latestReport: updated.latestReport,
                },
              }
            : prev,
        );
      }
      setToggleFeedback(
        nextAvailability === 'available'
          ? 'Availability updated to Available.'
          : 'Availability updated to Not Available.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setTogglingAvailability(false);
    }
  };

  return (
    <WorkspaceLayout
      currentPath="/dashboard"
      pageTitle={isAdmin ? 'Administrator Overview' : 'User Dashboard'}
      onNavigate={onNavigate}
    >
      {/* Personalized Welcome Header */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-semibold text-emerald-700">Account Active</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>
                {isAdmin
                  ? 'Protected Portal Administrator'
                  : isDonor
                    ? 'Common User Account · Voluntary Donor Enrolled'
                    : 'Common User Account'}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">Member since {formatDate(user.createdAt)}</span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Welcome, {user.fullName}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              {isAdmin
                ? 'Your protected administrator session is active. Monitor live portal metrics including registered users, voluntary donors, blood requests, and document freshness status.'
                : 'Submit hospital-linked blood requests, manage your optional voluntary donor profile, and monitor your blood report freshness from one unified account.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                <UserCog className="h-4 w-4" aria-hidden="true" />
                <span>Manage Profile</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/requests/new')}
                  className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Request Blood</span>
                </button>
                {isDonor ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor')}
                    className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
                  >
                    <UserCheck className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                    <span>Donor Profile</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor/register')}
                    className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
                  >
                    <HeartHandshake className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                    <span>Become a Donor</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Incoming Donor Matching Requests Banner */}
      {!isAdmin && isDonor && pendingInvitationsCount > 0 && (
        <div
          role="status"
          className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-[#991B1B]/25 bg-[#FEF2F2] px-5 py-4 text-slate-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#991B1B]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-950">
                You have{' '}
                <span className="font-mono tabular-nums text-[#991B1B]">
                  {pendingInvitationsCount}
                </span>{' '}
                verified matching blood request{pendingInvitationsCount === 1 ? '' : 's'} awaiting
                your response
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Review the hospital details and your match score breakdown, then choose Accept or
                Decline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/donor/invitations')}
            className="btn-crimson-3d inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <span>Review Matching Requests</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Blood Report Freshness Warning Banner (Exact Required Messages) */}
      {!isAdmin &&
        isDonor &&
        latestReport &&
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
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  latestReport.freshnessStatus === 'Outdated' ? 'text-red-600' : 'text-amber-600'
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold">
                  Blood Report Status: {latestReport.freshnessStatus}{' '}
                  <span className="font-mono text-xs font-medium tabular-nums">
                    ({latestReport.reportAge} days since blood test on{' '}
                    {formatDate(latestReport.bloodTestDate)})
                  </span>
                </p>
                <p className="mt-0.5 text-sm">{latestReport.noticeMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/donor/reports')}
              className="btn-crimson-3d inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Fresh Report</span>
            </button>
          </div>
        )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 4-Column 3D-Elevated KPI Summary Strip */}
      <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="surface-3d h-28 animate-pulse rounded-2xl p-5"
              aria-hidden="true"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-28 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-36 rounded bg-slate-100" />
            </div>
          ))
        ) : isAdmin ? (
          <>
            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Registered Users</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {summary?.adminOverview?.totalRegisteredUsers ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary?.adminOverview?.totalAdmins ?? 1} administrator account on record
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Registered Donors</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#991B1B]">
                {summary?.adminOverview?.totalDonors ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Optional donor profiles linked</p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Blood Requests</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {summary?.adminOverview?.totalBloodRequests ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary?.adminOverview?.pendingHospitalLeads ?? 0} unlisted hospital leads
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Outdated Reports</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  (summary?.adminOverview?.outdatedReports ?? 0) > 0
                    ? 'text-red-700'
                    : 'text-emerald-700'
                }`}
              >
                {summary?.adminOverview?.outdatedReports ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Latest reports tested 21+ days ago</p>
            </TiltSurface>
          </>
        ) : (
          <>
            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">My Blood Requests</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {summary?.myRequestsCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{summary?.activeRequestsCount ?? 0}</span>{' '}
                open or awaiting onboarding
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Donor Status</p>
              <p
                className={`mt-2 font-display text-2xl font-bold ${
                  !isDonor
                    ? 'text-slate-800'
                    : donor?.availability === 'available'
                      ? 'text-emerald-700'
                      : 'text-slate-700'
                }`}
              >
                {!isDonor
                  ? 'Not Enrolled'
                  : donor?.availability === 'available'
                    ? 'Available'
                    : 'Not Available'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isDonor && donor
                  ? `Blood Group ${donor.bloodGroup} · ${donor.donorProfileStatus === 'active' ? 'Profile Active' : 'Profile Inactive'}`
                  : 'Optional voluntary enrollment'}
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Blood Report Freshness</p>
              <p
                className={`mt-2 font-display text-2xl font-bold ${
                  latestReport ? getFreshnessTextClass(latestReport.freshnessStatus) : 'text-slate-800'
                }`}
              >
                {latestReport ? latestReport.freshnessStatus : 'Not Uploaded'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {latestReport ? (
                  <>
                    <span className="font-mono tabular-nums">{latestReport.reportAge}</span> days
                    old · {latestReport.hospitalVerificationStatus}
                  </>
                ) : (
                  'Required when enrolling as a donor'
                )}
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Profile Completeness</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#991B1B]">
                {completeness}%
              </p>
              <p className="mt-1 truncate text-xs text-slate-500">{user.location}</p>
            </TiltSurface>
          </>
        )}
      </section>

      {/* Standard User Operational Grid: Donor Action + Recent Requests */}
      {!isAdmin && (
        <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Donor Quick Panel */}
          <div className="surface-3d flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
            {isDonor && donor ? (
              <>
                <div>
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div className="flex items-center gap-2.5">
                      <UserCheck className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-slate-950">
                        Voluntary Donor Control
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#991B1B]">
                      {donor.bloodGroup}
                    </span>
                  </div>

                  <p className="mt-4 text-sm text-slate-600">
                    Toggle your current availability anytime. Your account can still create and
                    track blood requests regardless of your donor availability.
                  </p>

                  <div className="mt-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Current Availability</p>
                        <p
                          className={`mt-0.5 text-base font-semibold ${
                            donor.availability === 'available'
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {donor.availability === 'available' ? 'Available to Donate' : 'Not Available'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleAvailability}
                        disabled={togglingAvailability}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                          donor.availability === 'available'
                            ? 'btn-secondary-3d'
                            : 'btn-crimson-3d'
                        }`}
                      >
                        {togglingAvailability
                          ? 'Updating...'
                          : donor.availability === 'available'
                            ? 'Set Unavailable'
                            : 'Set Available'}
                      </button>
                    </div>
                    {toggleFeedback && (
                      <p className="mt-2.5 text-xs font-medium text-emerald-700">{toggleFeedback}</p>
                    )}
                  </div>

                  {latestReport && (
                    <div className="mt-4 text-xs text-slate-600">
                      <p>
                        Latest Blood Test:{' '}
                        <span className="font-mono font-medium text-slate-900">
                          {formatDate(latestReport.bloodTestDate)}
                        </span>{' '}
                        ·{' '}
                        <span className={`font-semibold ${getFreshnessTextClass(latestReport.freshnessStatus)}`}>
                          {latestReport.freshnessStatus}
                        </span>
                      </p>
                      <p className="mt-1 text-slate-500">
                        Review Status: {latestReport.hospitalVerificationStatus}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5 border-t border-slate-200 pt-5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor/invitations')}
                    className="btn-crimson-3d inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Matching Requests
                      {pendingInvitationsCount > 0 ? ` (${pendingInvitationsCount})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor')}
                    className="btn-secondary-3d inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    Donor Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor/reports')}
                    className="btn-secondary-3d inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    Blood Reports
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor/donations')}
                    className="btn-secondary-3d inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    Donation History
                    {(summary?.donorSummary?.donationsCount ?? 0) > 0
                      ? ` (${summary?.donorSummary?.donationsCount})`
                      : ''}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                    <HeartHandshake className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-slate-950">
                      Become a Voluntary Donor
                    </h3>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-600">
                    Enrollment is completely optional and links directly to your existing user
                    account. Provide your blood group, current location, blood test date, and upload
                    a blood report document (PDF, JPEG, or PNG) for hospital review.
                  </p>

                  <ul className="mt-4 space-y-2.5 text-xs text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>Freshness tracked from the blood test date (0–14d Recent, 15–20d Reminder, 21+d Outdated).</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>Reports are stored privately and never exposed publicly.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>You can still create blood requests for family or yourself anytime.</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-6 border-t border-slate-200 pt-5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/donor/register')}
                    className="btn-crimson-3d inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
                  >
                    <span>Enroll as a Donor</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Recent Blood Requests Panel */}
          <div className="surface-3d flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2.5">
                  <ClipboardList className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-950">
                      Recent Blood Requests
                    </h3>
                    <p className="text-xs text-slate-500">
                      Priority is automatically calculated from your required date
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/requests')}
                  className="btn-secondary-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
                >
                  View All
                </button>
              </div>

              {recentRequests.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-6 py-10 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    No blood requests submitted yet
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                    Any registered user—whether enrolled as a donor or not—can submit a blood
                    request linked to a hospital with automatic coordination priority tracking.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/requests/new')}
                    className="btn-crimson-3d mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create First Blood Request</span>
                  </button>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {recentRequests.map((reqItem) => (
                    <div
                      key={reqItem.requestId}
                      className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-950">
                          <span className="font-mono text-[#991B1B]">{reqItem.bloodGroup}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{reqItem.bloodComponent}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-xs font-medium tabular-nums text-slate-700">
                            {reqItem.unitsRequired} {reqItem.unitsRequired === 1 ? 'unit' : 'units'}
                          </span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{reqItem.requestId}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-slate-400" aria-hidden="true" />
                            {reqItem.hospitalName}
                          </span>
                        </p>
                      </div>

                      <div className="shrink-0 text-left sm:text-right">
                        <p className="text-xs font-semibold">
                          <span className={getPriorityTextClass(reqItem.requestPriority)}>
                            {reqItem.requestPriority} Priority
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-700">{reqItem.requestStatus}</span>
                        </p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                          Required {formatDate(reqItem.requiredDate)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Personal Account Record + Security Summary */}
      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Personal Account Record
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Stored securely in the portal database · Last updated {formatDate(user.updatedAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="btn-secondary-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              Update Info
            </button>
          </div>

          <dl className="mt-5 divide-y divide-slate-100 text-sm">
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Account ID</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 sm:col-span-2">
                {user.userId}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Full Name</dt>
              <dd className="font-medium text-slate-900 sm:col-span-2">{user.fullName}</dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Email Address</dt>
              <dd className="text-slate-900 sm:col-span-2">{user.email}</dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Mobile Number</dt>
              <dd className="font-mono tabular-nums text-slate-900 sm:col-span-2">{user.phone}</dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Location / Area</dt>
              <dd className="flex items-center gap-1.5 text-slate-900 sm:col-span-2">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" aria-hidden="true" />
                <span>{user.location}</span>
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Residential Address</dt>
              <dd className="text-slate-900 sm:col-span-2">{user.address}</dd>
            </div>
          </dl>
        </div>

        <div className="surface-3d flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
              <ShieldCheck className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-slate-950">
                {isAdmin ? 'Live Portal Governance Snapshot' : 'Account Security & Coordination'}
              </h3>
            </div>

            <ul className="mt-5 space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium text-slate-900">Authenticated Session Active</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Protected routes, private report downloads, and role checks are verified on
                    every request.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium text-slate-900">
                    {isAdmin
                      ? `${summary?.adminOverview?.pendingHospitalLeads ?? 0} Unlisted Hospital Lead(s) Logged`
                      : 'Coordination Platform Scope'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {isAdmin
                      ? 'Unlisted hospitals submitted with blood requests are recorded safely and held until verified hospital onboarding launches.'
                      : 'The portal tracks project-defined report freshness and administrative priority; qualified hospital staff conduct all medical screening.'}
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium text-slate-900">Encrypted Credentials Stored</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Passwords are hashed on the server and blood report files are served only to
                    authorized accounts.
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="btn-secondary-3d inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Password &amp; Profile</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/about')}
              className="btn-secondary-3d inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              Portal Guidelines
            </button>
          </div>
        </div>
      </section>
    </WorkspaceLayout>
  );
}
