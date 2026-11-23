import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  PrivateDocumentModal,
  type PrivateDocPreview,
} from '../components/PrivateDocumentModal.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { ApiError, apiRequest, fetchAuthorizedBlobUrl } from '../lib/api.ts';
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  getFreshnessTextClass,
} from '../lib/clinicalRules.ts';
import type { HospitalBloodReportItem } from '../types/user.ts';

interface HospitalBloodReportsPageProps {
  onNavigate: (path: string) => void;
}

type ReviewFilter = 'pending' | 'approved' | 'rejected' | 'all';

export function HospitalBloodReportsPage({ onNavigate }: HospitalBloodReportsPageProps) {
  const [reports, setReports] = useState<HospitalBloodReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<ReviewFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PrivateDocPreview | null>(null);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectModalReport, setRejectModalReport] = useState<HospitalBloodReportItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ reports: HospitalBloodReportItem[] }>(
        '/api/hospital/blood-reports',
      );
      setReports(data.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donor blood reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const closePreview = useCallback(() => {
    setPreview((curr) => {
      if (curr) URL.revokeObjectURL(curr.blobUrl);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.blobUrl);
    };
  }, [preview]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterMode === 'pending' && r.hospitalVerificationStatus !== 'Pending Hospital Review') {
        return false;
      }
      if (filterMode === 'approved' && r.hospitalVerificationStatus !== 'Approved') return false;
      if (filterMode === 'rejected' && r.hospitalVerificationStatus !== 'Rejected') return false;
      if (!q) return true;
      return (
        r.donorName.toLowerCase().includes(q) ||
        r.donorId.toLowerCase().includes(q) ||
        r.donorBloodGroup.toLowerCase().includes(q) ||
        r.donorLocation.toLowerCase().includes(q) ||
        r.reportId.toLowerCase().includes(q)
      );
    });
  }, [reports, filterMode, searchQuery]);

  const handleViewDocument = async (report: HospitalBloodReportItem) => {
    setLoadingDocId(report.reportId);
    setError(null);
    try {
      const result = await fetchAuthorizedBlobUrl(`/api/donor/reports/${report.reportId}/file`);
      setPreview((curr) => {
        if (curr) URL.revokeObjectURL(curr.blobUrl);
        return {
          title: `${report.donorName} · Blood Report (${report.donorBloodGroup})`,
          subtitle: `${report.reportId} · Blood Test Date: ${formatDate(report.bloodTestDate)} (${report.freshnessStatus})`,
          fileName: report.originalFileName,
          blobUrl: result.blobUrl,
          contentType: result.contentType,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open donor blood report.');
    } finally {
      setLoadingDocId(null);
    }
  };

  const handleApproveReport = async (reportId: string) => {
    setProcessingId(reportId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; report: HospitalBloodReportItem }>(
        `/api/hospital/blood-reports/${reportId}/review`,
        {
          method: 'PATCH',
          body: { decision: 'Approved' },
        },
      );
      setReports((prev) =>
        prev.map((item) =>
          item.reportId === reportId
            ? {
                ...item,
                hospitalVerificationStatus: data.report.hospitalVerificationStatus,
                reviewedBy: data.report.reviewedBy,
                reviewDate: data.report.reviewDate,
                rejectionReason: null,
              }
            : item,
        ),
      );
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve blood report.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectModalReport) return;
    if (rejectionReason.trim().length < 5) {
      setRejectError('Please provide a clear rejection reason (at least 5 characters).');
      return;
    }

    setProcessingId(rejectModalReport.reportId);
    setRejectError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; report: HospitalBloodReportItem }>(
        `/api/hospital/blood-reports/${rejectModalReport.reportId}/review`,
        {
          method: 'PATCH',
          body: { decision: 'Rejected', rejectionReason: rejectionReason.trim() },
        },
      );
      setReports((prev) =>
        prev.map((item) =>
          item.reportId === rejectModalReport.reportId
            ? {
                ...item,
                hospitalVerificationStatus: data.report.hospitalVerificationStatus,
                reviewedBy: data.report.reviewedBy,
                reviewDate: data.report.reviewDate,
                rejectionReason: data.report.rejectionReason,
              }
            : item,
        ),
      );
      setRejectModalReport(null);
      setRejectionReason('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setRejectError(err.message);
      else setRejectError('Unable to reject blood report.');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = reports.filter(
    (r) => r.hospitalVerificationStatus === 'Pending Hospital Review',
  ).length;
  const approvedCount = reports.filter((r) => r.hospitalVerificationStatus === 'Approved').length;
  const rejectedCount = reports.filter((r) => r.hospitalVerificationStatus === 'Rejected').length;

  return (
    <WorkspaceLayout
      currentPath="/hospital/reports"
      pageTitle="Donor Blood Report Review"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          <span>Verified Hospital Clinical Review</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-amber-700">{pendingCount} Pending</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-emerald-700">{approvedCount} Approved</span>
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
          Donor Blood Report Verification
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Inspect each donor&apos;s private blood report document, compare the blood test date
          against the upload date, and approve or reject reports for upcoming donor matching.
          Outdated reports (21+ days since blood test) cannot be approved.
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
            onClick={loadReports}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Filter & Search */}
      <section className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'pending', label: `Pending Review (${pendingCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'rejected', label: `Rejected (${rejectedCount})` },
              { id: 'all', label: `All (${reports.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filterMode === tab.id
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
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
            placeholder="Search donor, blood group, location..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#991B1B] focus:outline-none"
          />
        </div>
      </section>

      <section className="mt-6 space-y-4">
        {loading ? (
          Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="surface-3d h-36 animate-pulse rounded-2xl p-6" />
          ))
        ) : filteredReports.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold text-slate-950">
              No donor blood reports in this view
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Uploaded donor reports will appear here for hospital clinical verification.
            </p>
          </div>
        ) : (
          filteredReports.map((report) => {
            const isOutdated = report.freshnessStatus === 'Outdated';
            return (
              <article key={report.reportId} className="surface-3d rounded-2xl p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">
                        {report.reportId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-bold ${getFreshnessTextClass(report.freshnessStatus)}`}>
                        {report.freshnessStatus} ({report.reportAge}d old)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-900">
                        {report.hospitalVerificationStatus}
                      </span>
                    </p>
                    <h3 className="mt-1.5 flex flex-wrap items-center gap-x-2 font-display text-lg font-bold text-slate-950">
                      <span className="font-mono text-[#991B1B]">{report.donorBloodGroup}</span>
                      <span>{report.donorName}</span>
                      <span className="font-mono text-xs font-medium text-slate-500">
                        ({report.donorId})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleViewDocument(report)}
                      disabled={loadingDocId === report.reportId}
                      className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                    >
                      {loadingDocId === report.reportId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>View Document</span>
                    </button>

                    {report.hospitalVerificationStatus !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() => handleApproveReport(report.reportId)}
                        disabled={isOutdated || processingId === report.reportId}
                        title={
                          isOutdated
                            ? 'Outdated reports (21+ days old) cannot be approved under freshness rules.'
                            : 'Approve donor blood report'
                        }
                        className="btn-crimson-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                    )}

                    {report.hospitalVerificationStatus !== 'Rejected' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectModalReport(report);
                          setRejectionReason('');
                          setRejectError(null);
                        }}
                        disabled={processingId === report.reportId}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>

                {isOutdated && (
                  <p className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Report blood test date is {report.reportAge} days old (Outdated). Approval is
                      disabled under project-defined freshness rules until the donor uploads a newly
                      tested report.
                    </span>
                  </p>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-medium text-slate-400">Blood Test Date</p>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-950">
                      {formatDate(report.bloodTestDate)}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Uploaded {formatDateTime(report.uploadDate)}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-400">Donor Location &amp; Contact</p>
                    <p className="mt-0.5 font-medium text-slate-900">{report.donorLocation}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                      {report.donorContact}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-400">Availability &amp; Last Donation</p>
                    <p className="mt-0.5 font-medium text-slate-900">
                      {report.donorAvailability === 'available' ? 'Available' : 'Not Available'}
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                      Last: {formatDate(report.donorLastDonationDate)}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-400">Document &amp; Review</p>
                    <p className="mt-0.5 truncate text-slate-900">
                      {report.originalFileName} ({formatFileSize(report.fileSize)})
                    </p>
                    {report.reviewedBy && (
                      <p className="mt-0.5 text-slate-500">Reviewed by {report.reviewedBy}</p>
                    )}
                  </div>
                </div>

                {report.rejectionReason && (
                  <p className="mt-3 rounded-xl border border-red-100 bg-red-50/70 px-3.5 py-2 text-xs text-red-800">
                    <span className="font-semibold">Rejection Reason: </span>
                    {report.rejectionReason}
                  </p>
                )}
              </article>
            );
          })
        )}
      </section>

      <PrivateDocumentModal preview={preview} onClose={closePreview} />

      {/* Reject Blood Report Modal */}
      {rejectModalReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reject Donor Blood Report"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Reject Donor Blood Report
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {rejectModalReport.reportId} · {rejectModalReport.donorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalReport(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {rejectError && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {rejectError}
              </p>
            )}

            <form onSubmit={handleRejectSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="rpt-rej-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Reason for Rejection <span className="text-[#991B1B]">*</span>
                </label>
                <textarea
                  id="rpt-rej-reason"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Report scan is illegible or blood test date does not match printed lab header."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setRejectModalReport(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === rejectModalReport.reportId}
                  className="rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {processingId === rejectModalReport.reportId ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
