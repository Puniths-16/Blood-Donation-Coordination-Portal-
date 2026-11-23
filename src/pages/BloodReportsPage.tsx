import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileUp,
  HeartHandshake,
  Info,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiRequest, fetchAuthorizedBlobUrl } from '../lib/api.ts';
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  getFreshnessTextClass,
  getTodayDateString,
  previewReportFreshness,
} from '../lib/clinicalRules.ts';
import type { BloodReport, DonorMeResponse, DonorProfile } from '../types/user.ts';

interface BloodReportsPageProps {
  onNavigate: (path: string) => void;
}

const ACCEPTED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface PreviewState {
  report: BloodReport;
  blobUrl: string;
  contentType: string;
}

export function BloodReportsPage({ onNavigate }: BloodReportsPageProps) {
  const { setIsDonor } = useAuth();
  const [loading, setLoading] = useState(true);
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [latestReport, setLatestReport] = useState<BloodReport | null>(null);
  const [reports, setReports] = useState<BloodReport[]>([]);

  // Renewal upload form state
  const [bloodTestDate, setBloodTestDate] = useState('');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Private document viewer modal state
  const [loadingReportId, setLoadingReportId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const freshnessPreview = useMemo(() => {
    if (!bloodTestDate) return null;
    return previewReportFreshness(bloodTestDate);
  }, [bloodTestDate]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DonorMeResponse>('/api/donor/me');
      setIsDonor(data.isDonor);
      setDonor(data.donor);
      setLatestReport(data.latestReport);
      setReports(data.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load blood reports.');
    } finally {
      setLoading(false);
    }
  }, [setIsDonor]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // Clean up object URLs on modal close or unmount
  const closePreview = useCallback(() => {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.blobUrl);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview.blobUrl);
      }
    };
  }, [preview]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.bloodReport;
      return next;
    });

    if (!file) {
      setReportFile(null);
      return;
    }

    if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
      setReportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        bloodReport: 'Only PDF, JPEG, or PNG documents are accepted.',
      }));
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setReportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        bloodReport: 'File size must not exceed 5 MB.',
      }));
      return;
    }

    setReportFile(file);
  };

  const handleUploadRenewal = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!bloodTestDate) {
      nextErrors.bloodTestDate = 'Enter the blood test date printed on the report.';
    } else if (freshnessPreview?.isFuture) {
      nextErrors.bloodTestDate = 'Blood test date cannot be in the future.';
    }
    if (!reportFile) {
      nextErrors.bloodReport = 'Select a PDF, JPEG, or PNG blood report document.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError('Please review the blood report upload fields.');
      return;
    }

    const formData = new FormData();
    formData.append('bloodTestDate', bloodTestDate.trim());
    formData.append('bloodReport', reportFile!);

    setUploading(true);
    try {
      const data = await apiRequest<DonorMeResponse>('/api/donor/reports', {
        method: 'POST',
        body: formData,
      });
      setDonor(data.donor);
      setLatestReport(data.latestReport);
      setReports(data.reports);
      setBloodTestDate('');
      setReportFile(null);
      setSuccessMessage(
        data.message ??
          'New blood report uploaded securely. Prior reports have been preserved in your archive.',
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to upload blood report. Please try again.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleViewDocument = async (report: BloodReport) => {
    setLoadingReportId(report.reportId);
    setError(null);
    try {
      const result = await fetchAuthorizedBlobUrl(`/api/donor/reports/${report.reportId}/file`);
      setPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.blobUrl);
        return {
          report,
          blobUrl: result.blobUrl,
          contentType: result.contentType,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open blood report document.');
    } finally {
      setLoadingReportId(null);
    }
  };

  if (loading) {
    return (
      <WorkspaceLayout currentPath="/donor/reports" pageTitle="Blood Reports" onNavigate={onNavigate}>
        <div className="surface-3d h-64 animate-pulse rounded-2xl p-8" aria-hidden="true" />
      </WorkspaceLayout>
    );
  }

  if (!donor) {
    return (
      <WorkspaceLayout currentPath="/donor/reports" pageTitle="Blood Reports" onNavigate={onNavigate}>
        <section className="surface-3d mx-auto max-w-2xl rounded-2xl p-8 text-center">
          <HeartHandshake className="mx-auto h-10 w-10 text-[#991B1B]" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-950">
            Enroll as a Donor to Manage Blood Reports
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Blood report uploads and freshness monitoring are part of your optional voluntary donor
            profile.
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
    <WorkspaceLayout
      currentPath="/donor/reports"
      pageTitle="Blood Reports & Freshness"
      onNavigate={onNavigate}
    >
      {/* Top Explanation & Privacy Header */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
              <span>Private Access Control Enforced</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-800">{donor.donorId}</span>
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950">
              Blood Report Freshness Monitoring
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Report freshness is calculated from the <strong>blood test date</strong>, not the
              upload date: <strong>0–14 days Recent</strong>,{' '}
              <strong>15–20 days Renewal Reminder</strong>, and <strong>21+ days Outdated</strong>.
              Uploading a renewed report preserves all previous reports in your archive.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/donor')}
            className="btn-secondary-3d shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            Back to Donor Profile
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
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
        {/* Current Latest Report Status */}
        <section className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-slate-950">
                Current Active Blood Report
              </h3>
            </div>
            {latestReport && (
              <span className="font-mono text-xs font-semibold text-slate-500">
                {latestReport.reportId}
              </span>
            )}
          </div>

          {latestReport ? (
            <div className="mt-5">
              {latestReport.noticeMessage && (
                <div
                  role="alert"
                  className={`mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                    latestReport.freshnessStatus === 'Outdated'
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{latestReport.noticeMessage}</p>
                    {latestReport.excludedFromMatchingByAge && (
                      <p className="mt-1">
                        Reports tested 21 or more days ago are excluded from active donor matching
                        under project-defined freshness rules until a newly tested report is
                        uploaded and approved by a verified hospital.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <dl className="divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Freshness Category</dt>
                  <dd
                    className={`font-semibold ${getFreshnessTextClass(latestReport.freshnessStatus)}`}
                  >
                    {latestReport.freshnessStatus}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Blood Test Date</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-950">
                    {formatDate(latestReport.bloodTestDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Upload Date</dt>
                  <dd className="font-mono text-xs tabular-nums text-slate-700">
                    {formatDateTime(latestReport.uploadDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Age Since Blood Test</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-950">
                    {latestReport.reportAge} {latestReport.reportAge === 1 ? 'day' : 'days'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Hospital Review Status</dt>
                  <dd className="font-medium text-slate-900">
                    {latestReport.hospitalVerificationStatus}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-slate-500">Document File</dt>
                  <dd className="max-w-[220px] truncate text-xs text-slate-700">
                    {latestReport.originalFileName} ({formatFileSize(latestReport.fileSize)})
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <p className="text-xs text-slate-500">
                  Project-defined freshness rule only; not a medical diagnosis.
                </p>
                <button
                  type="button"
                  onClick={() => handleViewDocument(latestReport)}
                  disabled={loadingReportId === latestReport.reportId}
                  className="btn-secondary-3d inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {loadingReportId === latestReport.reportId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>View Document</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-5 text-sm text-slate-500">No blood report found on record.</p>
          )}
        </section>

        {/* Upload Newly Tested Blood Report Form */}
        <form
          onSubmit={handleUploadRenewal}
          className="surface-3d rounded-2xl p-6 sm:p-7 lg:col-span-6"
          noValidate
        >
          <div className="border-b border-slate-200 pb-4">
            <h3 className="font-display text-lg font-semibold text-slate-950">
              Upload Newly Tested Blood Report
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Renewing your report archives previous uploads safely and queues the new document for
              hospital review
            </p>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="renew-test-date"
                className="block text-xs font-semibold text-slate-700"
              >
                New Blood Test Date <span className="text-[#991B1B]">*</span>
              </label>
              <input
                id="renew-test-date"
                type="date"
                max={today}
                value={bloodTestDate}
                onChange={(e) => {
                  setBloodTestDate(e.target.value);
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.bloodTestDate;
                    return next;
                  });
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
                    Calculated Freshness:{' '}
                    <span className={getFreshnessTextClass(freshnessPreview.freshnessStatus)}>
                      {freshnessPreview.freshnessStatus}
                    </span>{' '}
                    <span className="font-mono tabular-nums">
                      ({freshnessPreview.reportAge}{' '}
                      {freshnessPreview.reportAge === 1 ? 'day' : 'days'} old)
                    </span>
                  </p>
                  {freshnessPreview.noticeMessage ? (
                    <p className="mt-1">{freshnessPreview.noticeMessage}</p>
                  ) : (
                    <p className="mt-1 flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Within the 0–14 day recent document window.</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="renew-report-file"
                className="block text-xs font-semibold text-slate-700"
              >
                Blood Report File (PDF, JPEG, or PNG · Max 5 MB){' '}
                <span className="text-[#991B1B]">*</span>
              </label>
              <label
                htmlFor="renew-report-file"
                className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-6 text-center transition-colors hover:border-[#991B1B]/60 hover:bg-red-50/30"
              >
                <FileUp className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                <span className="mt-2 text-xs font-semibold text-slate-900">
                  {reportFile ? reportFile.name : 'Select Renewed Blood Report'}
                </span>
                <span className="mt-0.5 text-xs text-slate-500">
                  {reportFile
                    ? `${formatFileSize(reportFile.size)} · Ready to upload`
                    : 'Click to browse PDF, JPG, or PNG'}
                </span>
                <input
                  id="renew-report-file"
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

          <div className="mt-6 flex justify-end border-t border-slate-200 pt-5">
            <button
              type="submit"
              disabled={uploading}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>{uploading ? 'Uploading Report...' : 'Upload Renewed Report'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Uploaded Report Archive Table */}
      <section className="surface-3d mt-8 rounded-2xl p-6 sm:p-7">
        <div className="border-b border-slate-200 pb-4">
          <h3 className="font-display text-lg font-semibold text-slate-950">
            Blood Report History Archive ({reports.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            All historical blood reports are preserved for audit traceability; only the latest
            report is evaluated for active matching
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 pr-4">Report ID</th>
                <th className="py-3 pr-4">Blood Test Date</th>
                <th className="py-3 pr-4">Upload Date</th>
                <th className="py-3 pr-4">Age</th>
                <th className="py-3 pr-4">Freshness</th>
                <th className="py-3 pr-4">Hospital Review</th>
                <th className="py-3 text-right">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((report) => (
                <tr key={report.reportId} className="hover:bg-slate-50/70">
                  <td className="py-3.5 pr-4">
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {report.reportId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {report.isLatest ? 'Latest Active' : 'Archived'}
                    </p>
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-slate-900">
                    {formatDate(report.bloodTestDate)}
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-slate-600">
                    {formatDateTime(report.uploadDate)}
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs font-medium tabular-nums text-slate-800">
                    {report.reportAge}d
                  </td>
                  <td className="py-3.5 pr-4 text-xs font-semibold">
                    <span className={getFreshnessTextClass(report.freshnessStatus)}>
                      {report.freshnessStatus}
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 text-xs text-slate-700">
                    {report.hospitalVerificationStatus}
                  </td>
                  <td className="py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleViewDocument(report)}
                      disabled={loadingReportId === report.reportId}
                      className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                    >
                      {loadingReportId === report.reportId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Private Document In-App Preview Modal (No window.open) */}
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Private Blood Report Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-slate-950">
                  {preview.report.originalFileName}
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {preview.report.reportId} · Blood Test Date:{' '}
                  {formatDate(preview.report.bloodTestDate)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={preview.blobUrl}
                  download={preview.report.originalFileName}
                  className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close document preview"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {preview.contentType.includes('pdf') ? (
                <iframe
                  src={preview.blobUrl}
                  title={preview.report.originalFileName}
                  className="h-[68vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="flex justify-center">
                  <img
                    src={preview.blobUrl}
                    alt={`Blood report ${preview.report.reportId}`}
                    className="max-h-[68vh] rounded-xl border border-slate-200 bg-white object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
