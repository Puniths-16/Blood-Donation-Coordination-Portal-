import {
  AlertCircle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileCheck2,
  History,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate, getPriorityTextClass } from '../lib/clinicalRules.ts';
import type {
  BloodRequest,
  HospitalDashboardMetrics,
  HospitalProfile,
} from '../types/user.ts';

interface HospitalDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function HospitalDashboardPage({ onNavigate }: HospitalDashboardPageProps) {
  const [hospital, setHospital] = useState<HospitalProfile | null>(null);
  const [metrics, setMetrics] = useState<HospitalDashboardMetrics | null>(null);
  const [priorityQueue, setPriorityQueue] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        hospital: HospitalProfile;
        metrics: HospitalDashboardMetrics;
        priorityQueue: BloodRequest[];
      }>('/api/hospital/dashboard');
      setHospital(data.hospital);
      setMetrics(data.metrics);
      setPriorityQueue(data.priorityQueue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hospital dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <WorkspaceLayout
      currentPath="/dashboard"
      pageTitle="Hospital Dashboard"
      onNavigate={onNavigate}
    >
      {/* Verified Hospital Header */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-semibold text-emerald-700">Admin Verified Facility</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">
                {hospital?.registrationNumber ?? '—'}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>{hospital ? `${hospital.location}, ${hospital.city}` : ''}</span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              {hospital?.hospitalName ?? 'Hospital Workspace'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Review blood requests assigned exclusively to your facility, inspect dynamic
              coordination priorities, and verify uploaded donor blood reports before donor matching
              is initiated.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/hospital/requests')}
              className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Verify Assigned Requests</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/hospital/reports')}
              className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <FileCheck2 className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <span>Review Blood Reports</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/hospital/donations')}
              className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <History className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <span>Donation Records</span>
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
            onClick={loadDashboard}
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
              <p className="text-xs font-medium text-slate-500">Assigned Blood Requests</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {metrics?.totalAssignedRequests ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.completedCount ?? 0}</span>{' '}
                completed · scoped to your facility
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Awaiting Verification</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
                {metrics?.awaitingVerification ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.criticalUrgentCount ?? 0}</span>{' '}
                Critical or Urgent priority
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Matching &amp; Accepted</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {(metrics?.verifiedCount ?? 0) +
                  (metrics?.matchingCount ?? 0) +
                  (metrics?.donorAcceptedCount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{metrics?.donorAcceptedCount ?? 0}</span>{' '}
                donor accepted ·{' '}
                <span className="font-mono tabular-nums">{metrics?.matchingCount ?? 0}</span>{' '}
                matching
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Reports &amp; Donations</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#991B1B]">
                {metrics?.pendingReportsCount ?? 0}{' '}
                <span className="text-xs font-medium text-slate-500">pending reports</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums text-emerald-700">
                  {metrics?.recordedDonationsCount ?? 0}
                </span>{' '}
                verified donations ·{' '}
                <span className="font-mono tabular-nums">{metrics?.rareRequestsCount ?? 0}</span>{' '}
                rare
              </p>
            </TiltSurface>
          </>
        )}
      </section>

      {/* Main Operational Panels */}
      <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Priority Verification Queue */}
        <div className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Active Priority Coordination Queue
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Ordered by automatic administrative priority (Critical &rarr; Urgent &rarr; Moderate
                &rarr; Normal)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/hospital/requests')}
              className="btn-secondary-3d whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              Open Full Queue
            </button>
          </div>

          {priorityQueue.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                No assigned requests waiting for verification
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                When users select <strong>{hospital?.hospitalName}</strong> while creating a blood
                request, it will appear here immediately with its calculated priority.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {priorityQueue.map((reqItem) => (
                <div
                  key={reqItem.requestId}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-950">
                      <span className="font-mono text-[#991B1B]">{reqItem.bloodGroup}</span>
                      <span>{reqItem.bloodComponent}</span>
                      <span className="font-mono text-xs tabular-nums text-slate-600">
                        ({reqItem.unitsRequired} {reqItem.unitsRequired === 1 ? 'unit' : 'units'})
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      <span className="font-mono">{reqItem.requestId}</span> · Patient:{' '}
                      {reqItem.patientReference}
                    </p>
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <p className={`text-xs font-bold ${getPriorityTextClass(reqItem.requestPriority)}`}>
                      {reqItem.requestPriority} Priority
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

        {/* Facility Credentials & Review Guide */}
        <div className="surface-3d flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
              <Building2 className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Verified Hospital Record
              </h3>
            </div>

            {hospital && (
              <dl className="mt-4 divide-y divide-slate-100 text-xs">
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-slate-500">Hospital ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">{hospital.hospitalId}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-slate-500">License / Reg No.</dt>
                  <dd className="font-mono text-slate-900">{hospital.registrationNumber}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-slate-500">Representative</dt>
                  <dd className="font-medium text-slate-900">{hospital.representativeName}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-slate-500">Location</dt>
                  <dd className="flex items-center gap-1 text-right text-slate-900">
                    <MapPin className="h-3 w-3 text-[#991B1B]" aria-hidden="true" />
                    <span>
                      {hospital.location}, {hospital.city}
                    </span>
                  </dd>
                </div>
              </dl>
            )}

            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs leading-relaxed text-slate-600">
              <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                <span>Clinical Verification Responsibility</span>
              </p>
              <p className="mt-1">
                Priority indicators and 14/21-day report freshness labels are administrative
                coordination aids. All clinical blood request verification and donor screening
                decisions remain under qualified hospital staff authority.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/hospital/reports')}
            className="btn-secondary-3d mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <span>Inspect Pending Donor Blood Reports</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>
    </WorkspaceLayout>
  );
}
