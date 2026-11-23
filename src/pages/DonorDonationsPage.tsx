import {
  AlertCircle,
  Building2,
  CalendarCheck2,
  Droplets,
  HeartHandshake,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/clinicalRules.ts';
import type { DonationHistoryItem, DonorProfile } from '../types/user.ts';

interface DonorDonationsPageProps {
  onNavigate: (path: string) => void;
}

interface DonorDonationsResponse {
  isDonor: boolean;
  donor: DonorProfile | null;
  donations: DonationHistoryItem[];
  summary: {
    totalDonations: number;
    totalUnitsDonated: number;
    latestDonationDate: string | null;
  };
}

export function DonorDonationsPage({ onNavigate }: DonorDonationsPageProps) {
  const [data, setData] = useState<DonorDonationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await apiRequest<DonorDonationsResponse>('/api/donor/donations');
      setData(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your donation history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDonations();
  }, [loadDonations]);

  return (
    <WorkspaceLayout
      currentPath="/donor/donations"
      pageTitle="Donation History"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          <span>Verified Voluntary Donation Ledger</span>
          {data?.donor && (
            <>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold text-[#991B1B]">
                Blood Group {data.donor.bloodGroup}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">{data.donor.donorId}</span>
            </>
          )}
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
          My Donation History
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Verified blood donations recorded by accredited hospitals appear below automatically,
          updating your most recent donation date for future coordination.
        </p>
      </section>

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
            onClick={loadDonations}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && data && !data.isDonor ? (
        <section className="surface-3d mt-6 rounded-2xl px-6 py-12 text-center">
          <HeartHandshake className="mx-auto h-8 w-8 text-[#991B1B]" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-bold text-slate-950">
            You are not enrolled as a voluntary donor yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Enroll optionally as a voluntary donor on your account to receive verified hospital
            matching invitations and track your verified donation history.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/donor/register')}
            className="btn-crimson-3d mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>Enroll as a Donor</span>
          </button>
        </section>
      ) : (
        <>
          {/* Summary Strip */}
          <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {loading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="surface-3d h-28 animate-pulse rounded-2xl p-5" />
              ))
            ) : (
              <>
                <TiltSurface maxTilt={3} className="rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Total Verified Donations</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#991B1B]">
                    {data?.summary.totalDonations ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Confirmed by verified hospitals</p>
                </TiltSurface>

                <TiltSurface maxTilt={3} className="rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Total Units Donated</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                    {data?.summary.totalUnitsDonated ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Across all blood components</p>
                </TiltSurface>

                <TiltSurface maxTilt={3} className="rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Most Recent Donation</p>
                  <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-emerald-700">
                    {data?.summary.latestDonationDate
                      ? formatDate(data.summary.latestDonationDate)
                      : 'None recorded'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Synced with donor profile</p>
                </TiltSurface>
              </>
            )}
          </section>

          {/* Donation Records List */}
          <section className="mt-6 space-y-4">
            {loading ? (
              <div className="surface-3d h-40 animate-pulse rounded-2xl p-6" />
            ) : (data?.donations.length ?? 0) === 0 ? (
              <div className="surface-3d rounded-2xl px-6 py-12 text-center">
                <Droplets className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-display text-lg font-semibold text-slate-950">
                  No verified donations logged yet
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  When a verified hospital completes a coordinated blood request or logs your
                  voluntary donation at their blood bank desk, your official record will appear
                  here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/donor/invitations')}
                  className="btn-secondary-3d mt-5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  View Matching Requests
                </button>
              </div>
            ) : (
              data!.donations.map((item) => (
                <article key={item.historyId} className="surface-3d rounded-2xl p-6">
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {item.historyId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700">
                          {item.donationStatus}
                        </span>
                        {item.requestId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-700">
                              Request {item.requestId}
                            </span>
                          </>
                        )}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-950">
                        <span className="font-mono text-[#991B1B]">{item.bloodGroup}</span>{' '}
                        <span>{item.bloodComponent}</span>{' '}
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-600">
                          ({item.unitsDonated} {item.unitsDonated === 1 ? 'unit' : 'units'})
                        </span>
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800">
                      <CalendarCheck2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>{formatDate(item.donationDate)}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-3">
                    <div>
                      <p className="font-medium text-slate-400">Verified Hospital</p>
                      <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                        <Building2 className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                        <span>{item.hospitalName}</span>
                      </p>
                      <p className="mt-0.5 text-slate-500">{item.hospitalCity}</p>
                    </div>

                    <div>
                      <p className="font-medium text-slate-400">Recorded By</p>
                      <p className="mt-0.5 font-medium text-slate-900">{item.recordedBy}</p>
                      <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                        Logged {formatDate(item.createdAt)}
                      </p>
                    </div>

                    <div>
                      <p className="font-medium text-slate-400">Clinical / Coordination Notes</p>
                      <p className="mt-0.5 text-slate-700">
                        {item.remarks || 'Voluntary blood donation recorded at hospital desk.'}
                      </p>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </WorkspaceLayout>
  );
}
