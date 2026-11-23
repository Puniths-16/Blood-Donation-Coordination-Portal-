import {
  AlertCircle,
  BarChart3,
  CreditCard,
  Download,
  Droplets,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/clinicalRules.ts';
import type { AdminAnalyticsResponse } from '../types/user.ts';

interface AdminAnalyticsPageProps {
  onNavigate: (path: string) => void;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function AdminAnalyticsPage({ onNavigate }: AdminAnalyticsPageProps) {
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<AdminAnalyticsResponse>('/api/admin/analytics');
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portal analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = () => {
    if (!analytics) return;
    const s = analytics.summary;
    const lines: string[] = [
      'Blood Donation Coordination Portal — Live Database Report',
      `Generated At,${escapeCsvCell(analytics.generatedAt)}`,
      '',
      'PORTAL SUMMARY METRICS',
      'Metric,Value',
      `Registered Users,${s.totalUsers}`,
      `Enrolled Voluntary Donors,${s.totalDonors}`,
      `Available Active Donors,${s.availableDonors}`,
      `Approved Hospitals,${s.approvedHospitals}`,
      `Pending Hospital Applications,${s.pendingHospitals}`,
      `Total Blood Requests,${s.totalRequests}`,
      `Active Blood Requests,${s.activeRequests}`,
      `Rare / Limited-Availability Requests,${s.rareRequests}`,
      `Completed Blood Requests,${s.completedRequests}`,
      `Verified Donations Recorded,${s.totalDonations}`,
      `Total Units Donated,${s.totalUnitsDonated}`,
      `Successful Sandbox Payments,${s.successfulPaymentsCount}`,
      `Pending Sandbox Payments,${s.pendingPaymentsCount}`,
      `Failed Sandbox Payments,${s.failedPaymentsCount}`,
      `Total Sandbox Coordination Fees (INR),${s.totalSandboxFeeCollected}`,
      '',
      'BLOOD REQUESTS BY STATUS',
      'Status,Count',
      ...analytics.requestsByStatus.map((r) => `${escapeCsvCell(r.label)},${r.count}`),
      '',
      'DONORS BY BLOOD GROUP',
      'Blood Group,Total Donors,Available Active Donors',
      ...analytics.donorsByBloodGroup.map(
        (d) => `${escapeCsvCell(d.bloodGroup)},${d.total},${d.available}`,
      ),
      '',
      'SANDBOX PAYMENTS LEDGER',
      'Transaction ID,Request ID,Requester,Hospital,Amount (INR),Method,Status,Date',
      ...analytics.recentPayments.map((p) =>
        [
          p.transactionId,
          p.requestId,
          p.requesterName,
          p.hospitalName,
          p.amount,
          p.paymentMethod,
          p.paymentStatus,
          p.paymentDate,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
      '',
      'VERIFIED DONATION HISTORY LEDGER',
      'History ID,Donor,Blood Group,Component,Units,Hospital,Request ID,Donation Date',
      ...analytics.recentDonations.map((d) =>
        [
          d.historyId,
          d.donorName || d.donorId,
          d.bloodGroup,
          d.bloodComponent,
          d.unitsDonated,
          d.hospitalName,
          d.requestId || 'Direct',
          d.donationDate,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `blood-portal-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  };

  const s = analytics?.summary;
  const maxStatusCount = Math.max(
    1,
    ...(analytics?.requestsByStatus.map((item) => item.count) ?? [1]),
  );
  const maxPriorityCount = Math.max(
    1,
    ...(analytics?.requestsByPriority.map((item) => item.count) ?? [1]),
  );
  const maxDonorGroupCount = Math.max(
    1,
    ...(analytics?.donorsByBloodGroup.map((item) => item.total) ?? [1]),
  );
  const totalReportsFreshness =
    analytics?.reportsByFreshness.reduce((acc, item) => acc + item.count, 0) ?? 0;

  return (
    <WorkspaceLayout
      currentPath="/admin/analytics"
      pageTitle="Statistics & Reports"
      onNavigate={onNavigate}
    >
      {/* Header Banner */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span>Live SQLite Aggregations</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>Zero Placeholder Data</span>
              {analytics && (
                <>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    Updated {formatDate(analytics.generatedAt)}
                  </span>
                </>
              )}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              Portal Statistics, Visual Analytics &amp; Audit Reports
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Real-time operational metrics across blood requests, voluntary donor groups, report
              freshness, verified donation history, and sandbox rare-request coordination fees.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadAnalytics}
              className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!analytics}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV Report</span>
            </button>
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
            onClick={loadAnalytics}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top KPI Strip */}
      <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {loading || !s ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="surface-3d h-28 animate-pulse rounded-2xl p-5" />
          ))
        ) : (
          <>
            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Users &amp; Voluntary Donors</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {s.totalUsers}{' '}
                <span className="text-sm font-normal text-slate-400">/</span>{' '}
                <span className="text-[#991B1B]">{s.totalDonors}</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums text-emerald-700">{s.availableDonors}</span>{' '}
                donors currently available
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Blood Requests</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                {s.totalRequests}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums text-emerald-700">
                  {s.completedRequests}
                </span>{' '}
                completed ·{' '}
                <span className="font-mono tabular-nums text-[#991B1B]">{s.rareRequests}</span>{' '}
                rare/limited
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Verified Donations</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {s.totalDonations}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">{s.totalUnitsDonated}</span> total blood
                units logged
              </p>
            </TiltSurface>

            <TiltSurface maxTilt={3} className="rounded-2xl p-5">
              <p className="text-xs font-medium text-slate-500">Sandbox Coordination Fees</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#991B1B]">
                ₹{s.totalSandboxFeeCollected.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                {s.successfulPaymentsCount} paid · {s.pendingPaymentsCount} pending ·{' '}
                {s.failedPaymentsCount} failed
              </p>
            </TiltSurface>
          </>
        )}
      </section>

      {/* Visual Analytics Charts Grid (2 x 2) */}
      {!loading && analytics && (
        <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Chart 1: Requests by Status */}
          <div className="surface-3d rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-slate-950">
                  Blood Requests by Lifecycle Status
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {analytics.summary.totalRequests} total
              </span>
            </div>

            {analytics.summary.totalRequests === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No blood requests have been created yet. Live bars will populate as requests arrive.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {analytics.requestsByStatus.map((row) => {
                  const pct = Math.round((row.count / maxStatusCount) * 100);
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-950">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            row.label === 'Completed' || row.label === 'Donor Accepted'
                              ? 'bg-emerald-600'
                              : row.label === 'Rejected' || row.label === 'Cancelled'
                                ? 'bg-slate-400'
                                : 'bg-[#991B1B]'
                          }`}
                          style={{ width: `${row.count > 0 ? Math.max(pct, 4) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Chart 2: Enrolled Donors by Blood Group (SVG Column Chart) */}
          <div className="surface-3d rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-slate-950">
                  Registered Donors by Blood Group
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {analytics.summary.totalDonors} enrolled
              </span>
            </div>

            {analytics.summary.totalDonors === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No voluntary donors enrolled yet. Blood group distribution appears automatically
                when users enroll.
              </p>
            ) : (
              <div className="mt-5">
                <div className="grid grid-cols-8 items-end gap-2 pt-4">
                  {analytics.donorsByBloodGroup.map((item) => {
                    const totalH = Math.round((item.total / maxDonorGroupCount) * 128);
                    const availH = Math.round((item.available / maxDonorGroupCount) * 128);
                    return (
                      <div key={item.bloodGroup} className="flex flex-col items-center">
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-900">
                          {item.total}
                        </span>
                        <div className="relative mt-1.5 flex h-32 w-full max-w-[34px] items-end justify-center rounded-t-lg bg-slate-100">
                          <div
                            className="w-full rounded-t-lg bg-red-200 transition-all duration-500"
                            style={{ height: `${item.total > 0 ? Math.max(totalH, 8) : 0}px` }}
                            title={`${item.bloodGroup}: ${item.total} total, ${item.available} available`}
                          />
                          <div
                            className="absolute bottom-0 w-full rounded-t-lg bg-[#991B1B] transition-all duration-500"
                            style={{ height: `${item.available > 0 ? Math.max(availH, 6) : 0}px` }}
                          />
                        </div>
                        <span className="mt-2 font-mono text-xs font-bold text-slate-800">
                          {item.bloodGroup}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-4 text-center text-[11px] text-slate-500">
                  Deep crimson = Available active donors · Light crimson = Enrolled donors total
                </p>
              </div>
            )}
          </div>

          {/* Chart 3: Dynamic Priority Distribution */}
          <div className="surface-3d rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="font-display text-base font-bold text-slate-950">
                Requests by Dynamic Priority
              </h3>
              <span className="text-xs text-slate-500">Calculated from required date</span>
            </div>

            <div className="mt-5 space-y-3.5">
              {analytics.requestsByPriority.map((item) => {
                const pct = Math.round((item.count / maxPriorityCount) * 100);
                const barColor =
                  item.label === 'Critical'
                    ? 'bg-[#991B1B]'
                    : item.label === 'Urgent'
                      ? 'bg-orange-600'
                      : item.label === 'Moderate'
                        ? 'bg-amber-500'
                        : item.label === 'Normal'
                          ? 'bg-emerald-600'
                          : 'bg-slate-400';
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{item.label}</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-950">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${item.count > 0 ? Math.max(pct, 5) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 4: Blood Report Freshness Distribution */}
          <div className="surface-3d rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="font-display text-base font-bold text-slate-950">
                Donor Blood Report Freshness
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {totalReportsFreshness} latest report{totalReportsFreshness === 1 ? '' : 's'}
              </span>
            </div>

            {totalReportsFreshness === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No donor blood reports uploaded yet.
              </p>
            ) : (
              <div className="mt-5 space-y-5">
                {/* Segmented Bar */}
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                  {analytics.reportsByFreshness.map((seg) => {
                    const widthPct = (seg.count / totalReportsFreshness) * 100;
                    const color =
                      seg.label === 'Recent'
                        ? 'bg-emerald-600'
                        : seg.label === 'Renewal Reminder'
                          ? 'bg-amber-500'
                          : 'bg-red-600';
                    return (
                      <div
                        key={seg.label}
                        className={`${color} h-full`}
                        style={{ width: `${widthPct}%` }}
                        title={`${seg.label}: ${seg.count}`}
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  {analytics.reportsByFreshness.map((seg) => {
                    const pct = Math.round((seg.count / totalReportsFreshness) * 100);
                    return (
                      <div
                        key={seg.label}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                      >
                        <p className="text-[11px] font-semibold text-slate-600">{seg.label}</p>
                        <p
                          className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                            seg.label === 'Recent'
                              ? 'text-emerald-700'
                              : seg.label === 'Renewal Reminder'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {seg.count}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {pct}%
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sandbox Coordination Payments Audit Ledger */}
      {!loading && analytics && (
        <section className="surface-3d mt-8 overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-950">
                Sandbox Coordination Payments Audit Ledger
              </h3>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {analytics.recentPayments.length} transaction
              {analytics.recentPayments.length === 1 ? '' : 's'}
            </span>
          </div>

          {analytics.recentPayments.length === 0 ? (
            <p className="px-6 py-10 text-center text-xs text-slate-500">
              No sandbox coordination fee transactions recorded yet. Normal blood requests remain
              free (₹0); only rare or limited-availability requests generate sandbox transactions.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Transaction ID</th>
                    <th className="px-5 py-3">Request &amp; Hospital</th>
                    <th className="px-5 py-3">Requester</th>
                    <th className="px-5 py-3">Method</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.recentPayments.map((pay) => (
                    <tr key={pay.paymentId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                        {pay.transactionId}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-semibold text-slate-800">
                          {pay.requestId} · <span className="text-[#991B1B]">{pay.bloodGroup}</span>
                        </p>
                        <p className="text-slate-500">{pay.hospitalName}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{pay.requesterName}</p>
                        <p className="text-slate-500">{pay.requesterEmail}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{pay.paymentMethod}</td>
                      <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-slate-950">
                        ₹{pay.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`font-semibold ${
                            pay.paymentStatus === 'Successful'
                              ? 'text-emerald-700'
                              : pay.paymentStatus === 'Pending'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {pay.paymentStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono tabular-nums text-slate-600">
                        {formatDate(pay.paymentDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Portal-Wide Verified Donation History Table */}
      {!loading && analytics && (
        <section className="surface-3d mt-8 overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-950">
                Portal-Wide Verified Donation History
              </h3>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {analytics.recentDonations.length} record
              {analytics.recentDonations.length === 1 ? '' : 's'}
            </span>
          </div>

          {analytics.recentDonations.length === 0 ? (
            <p className="px-6 py-10 text-center text-xs text-slate-500">
              No verified blood donations have been recorded by hospitals yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">History ID</th>
                    <th className="px-5 py-3">Voluntary Donor</th>
                    <th className="px-5 py-3">Blood &amp; Units</th>
                    <th className="px-5 py-3">Hospital</th>
                    <th className="px-5 py-3">Linked Request</th>
                    <th className="px-5 py-3">Donation Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.recentDonations.map((don) => (
                    <tr key={don.historyId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                        {don.historyId}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{don.donorName || don.donorId}</p>
                        <p className="text-slate-500">{don.donorEmail}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-mono font-semibold text-[#991B1B]">
                          {don.bloodGroup}
                        </span>{' '}
                        · {don.bloodComponent} ({don.unitsDonated}u)
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{don.hospitalName}</p>
                        <p className="text-slate-500">{don.hospitalCity}</p>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-700">
                        {don.requestId || 'Direct'}
                      </td>
                      <td className="px-5 py-3.5 font-mono tabular-nums text-slate-700">
                        {formatDate(don.donationDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </WorkspaceLayout>
  );
}
