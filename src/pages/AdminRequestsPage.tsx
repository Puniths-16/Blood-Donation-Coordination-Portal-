import { AlertCircle, Building2, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RequestStatusTimeline } from '../components/RequestStatusTimeline.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate, formatDateTime, getPriorityTextClass } from '../lib/clinicalRules.ts';
import type { ExtendedBloodRequest, HospitalOnboardingLead } from '../types/user.ts';

interface AdminRequestsPageProps {
  onNavigate: (path: string) => void;
}

export function AdminRequestsPage({ onNavigate }: AdminRequestsPageProps) {
  const [requests, setRequests] = useState<ExtendedBloodRequest[]>([]);
  const [leads, setLeads] = useState<HospitalOnboardingLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        requests: ExtendedBloodRequest[];
        hospitalLeads: HospitalOnboardingLead[];
      }>('/api/admin/requests');
      setRequests(data.requests);
      setLeads(data.hospitalLeads);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portal blood requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(
      (r) =>
        r.requestId.toLowerCase().includes(q) ||
        r.hospitalName.toLowerCase().includes(q) ||
        r.patientReference.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q) ||
        r.bloodGroup.toLowerCase().includes(q) ||
        r.requestStatus.toLowerCase().includes(q),
    );
  }, [requests, searchQuery]);

  return (
    <WorkspaceLayout
      currentPath="/admin/requests"
      pageTitle="All Portal Blood Requests"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-mono tabular-nums text-slate-900">
                {requests.length} Total Requests
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-amber-700">
                {leads.length} Unlisted Hospital Leads
              </span>
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              Platform-Wide Blood Request Oversight
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Monitor live dynamic priority tiers, hospital verification outcomes, timestamped
              status histories, and unlisted hospital leads submitted by requesters.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, hospital, blood group..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#991B1B] focus:outline-none"
            />
          </div>
        </div>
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
            onClick={loadData}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* All Blood Requests List */}
      <section className="mt-6 space-y-4">
        {loading ? (
          <div className="surface-3d h-40 animate-pulse rounded-2xl p-6" />
        ) : filteredRequests.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No blood requests on record
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Blood requests submitted by registered users will appear here automatically.
            </p>
          </div>
        ) : (
          filteredRequests.map((reqItem) => (
            <article key={reqItem.requestId} className="surface-3d rounded-2xl p-6">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3.5 md:flex-row md:items-center">
                <div>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800">
                      {reqItem.requestId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-bold ${getPriorityTextClass(reqItem.requestPriority)}`}>
                      {reqItem.requestPriority} Priority
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900">{reqItem.requestStatus}</span>
                    {reqItem.donorMatchStats && reqItem.donorMatchStats.notifiedCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          {reqItem.donorMatchStats.notifiedCount} notified ·{' '}
                          {reqItem.donorMatchStats.acceptedCount} accepted
                        </span>
                      </>
                    )}
                  </p>
                  <h3 className="mt-1 flex flex-wrap items-center gap-x-2 font-display text-base font-bold text-slate-950">
                    <span className="font-mono text-[#991B1B]">{reqItem.bloodGroup}</span>
                    <span>{reqItem.bloodComponent}</span>
                    <span className="font-mono text-xs tabular-nums text-slate-600">
                      ({reqItem.unitsRequired} {reqItem.unitsRequired === 1 ? 'unit' : 'units'})
                    </span>
                  </h3>
                </div>

                <div className="text-left text-xs md:text-right">
                  <p className="font-semibold text-slate-900">
                    <Building2 className="mr-1 inline h-3.5 w-3.5 text-[#991B1B]" />
                    {reqItem.hospitalName}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    Required {formatDate(reqItem.requiredDate)} · By {reqItem.requesterName}
                  </p>
                </div>
              </div>

              <RequestStatusTimeline
                currentStatus={reqItem.requestStatus}
                requestPriority={reqItem.requestPriority}
                statusHistory={reqItem.statusHistory}
                compact
              />
            </article>
          ))
        )}
      </section>

      {/* Unlisted Hospital Onboarding Leads */}
      {leads.length > 0 && (
        <section className="surface-3d mt-8 rounded-2xl p-6">
          <div className="border-b border-slate-200 pb-3.5">
            <h3 className="font-display text-lg font-semibold text-slate-950">
              Unlisted Hospital Onboarding Leads ({leads.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Hospitals submitted by requesters that are not yet registered and verified on the
              portal
            </p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Hospital Name &amp; Location</th>
                  <th className="py-2.5 pr-4">Contact</th>
                  <th className="py-2.5 pr-4">Linked Request</th>
                  <th className="py-2.5 pr-4">Submitted By</th>
                  <th className="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((l) => (
                  <tr key={l.leadId}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-950">{l.hospitalName}</p>
                      <p className="text-slate-500">{l.hospitalLocation}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-700">
                      {l.hospitalContact || '—'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-700">{l.requestId || '—'}</td>
                    <td className="py-3 pr-4 text-slate-700">
                      <p>{l.submittedByName}</p>
                      <p className="text-slate-500">{l.submittedByEmail}</p>
                    </td>
                    <td className="py-3 font-mono text-[11px] tabular-nums text-slate-500">
                      {formatDateTime(l.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </WorkspaceLayout>
  );
}
