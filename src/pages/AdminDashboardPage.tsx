import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/clinicalRules.ts';
import type { AdminOverviewMetrics, HospitalProfile } from '../types/user.ts';

interface AdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const [metrics, setMetrics] = useState<AdminOverviewMetrics | null>(null);
  const [pendingHospitals, setPendingHospitals] = useState<HospitalProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        metrics: AdminOverviewMetrics;
        recentPendingHospitals: HospitalProfile[];
      }>('/api/admin/overview');
      setMetrics(data.metrics);
      setPendingHospitals(data.recentPendingHospitals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administrator overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <WorkspaceLayout
      currentPath="/dashboard"
      pageTitle="Administrator Dashboard"
      onNavigate={onNavigate}
    >
      {/* Admin Hero Header */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-semibold text-emerald-700">Protected Administrator Access</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>Live SQLite Governance Metrics</span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Portal Governance &amp; Hospital Verification
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Review pending hospital registrations and official certificates, monitor registered
              users and voluntary donors, and audit blood requests and document freshness across the
              coordination portal.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/admin/hospitals')}
              className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Review Hospital Approvals</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin/analytics')}
              className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <BarChart3 className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <span>Statistics &amp; Reports</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin/requests')}
              className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <ClipboardList className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <span>Monitor Requests</span>
            </button>
          </div>
        </div>
      </section>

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
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 4-Column 3D KPI Strip */}
      <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface-3d h-28 animate-pulse rounded-2xl p-5" />
          ))
        ) : (
          <>
            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Pending Hospital Approvals</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  (metrics?.pendingHospitals ?? 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {metrics?.pendingHospitals ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.approvedHospitals ?? 0}</span>{' '}
                verified ·{' '}
                <span className="font-mono tabular-nums">{metrics?.rejectedHospitals ?? 0}</span>{' '}
                rejected
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Registered Users</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {metrics?.totalUsers ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.totalDonors ?? 0}</span> voluntary
                donors ({metrics?.availableDonors ?? 0} available)
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Blood Requests</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {metrics?.totalRequests ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  {metrics?.criticalOrUrgentRequests ?? 0}
                </span>{' '}
                Critical/Urgent ·{' '}
                <span className="font-mono tabular-nums">{metrics?.verifiedRequests ?? 0}</span>{' '}
                verified
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Blood Report Freshness</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  (metrics?.outdatedReports ?? 0) > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {metrics?.outdatedReports ?? 0} Outdated
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.recentReports ?? 0}</span> Recent
                · <span className="font-mono tabular-nums">{metrics?.reminderReports ?? 0}</span>{' '}
                Reminder
              </p>
            </TiltSurface>
          </>
        )}
      </section>

      {/* Main Two-Column Governance Section */}
      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pending Hospital Verification Queue */}
        <div className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Hospitals Awaiting Verification
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Approve official certificates before hospitals can verify requests or review donor
                reports
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admin/hospitals')}
              className="btn-secondary-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              Manage All
            </button>
          </div>

          {pendingHospitals.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                No hospital applications pending approval
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                New hospitals registering through the separate Hospital Registration portal will
                appear here immediately for certificate review.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {pendingHospitals.map((h) => (
                <div
                  key={h.hospitalId}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{h.hospitalName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{h.registrationNumber}</span> · {h.location},{' '}
                      {h.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {formatDate(h.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/admin/hospitals')}
                      className="btn-crimson-3d rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Platform Status Breakdown */}
        <div className="surface-3d flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
              <ShieldCheck className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Operational Breakdown
              </h3>
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Requests Awaiting Hospital Verification</dt>
                <dd className="font-mono font-semibold tabular-nums text-amber-700">
                  {metrics?.awaitingVerificationRequests ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Requests Pending Unlisted Onboarding</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {metrics?.pendingOnboardingRequests ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Unlisted Hospital Leads Logged</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {metrics?.pendingHospitalLeads ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Donor Blood Reports Pending Review</dt>
                <dd className="font-mono font-semibold tabular-nums text-[#991B1B]">
                  {metrics?.pendingReviewReports ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Rare / Limited-Availability Requests</dt>
                <dd className="font-mono font-semibold tabular-nums text-[#991B1B]">
                  {metrics?.rareRequests ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Verified Donations Logged</dt>
                <dd className="font-mono font-semibold tabular-nums text-emerald-700">
                  {metrics?.totalDonations ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Sandbox Coordination Fees Collected</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  ₹{(metrics?.totalSandboxFeeCollected ?? 0).toLocaleString('en-IN')} (
                  {metrics?.successfulPaymentsCount ?? 0} paid)
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500">Suspended User Accounts</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {metrics?.suspendedUsers ?? 0}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={() => onNavigate('/admin/users')}
              className="btn-secondary-3d inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Users &amp; Donors</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin/requests')}
              className="btn-secondary-3d inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            >
              <span>All Requests</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </WorkspaceLayout>
  );
}
