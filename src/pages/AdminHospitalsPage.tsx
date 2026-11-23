import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  User,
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
import { formatDateTime, formatFileSize } from '../lib/clinicalRules.ts';
import type { HospitalProfile } from '../types/user.ts';

interface AdminHospitalsPageProps {
  onNavigate: (path: string) => void;
}

type HospitalFilter = 'pending' | 'approved' | 'rejected' | 'all';

export function AdminHospitalsPage({ onNavigate }: AdminHospitalsPageProps) {
  const [hospitals, setHospitals] = useState<HospitalProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<HospitalFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  const [loadingDocKey, setLoadingDocKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<PrivateDocPreview | null>(null);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectModalHospital, setRejectModalHospital] = useState<HospitalProfile | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const loadHospitals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ hospitals: HospitalProfile[] }>('/api/admin/hospitals');
      setHospitals(data.hospitals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hospital applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHospitals();
  }, [loadHospitals]);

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

  const filteredHospitals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hospitals.filter((h) => {
      if (filterMode === 'pending' && h.verificationStatus !== 'Pending Verification') return false;
      if (filterMode === 'approved' && h.verificationStatus !== 'Approved') return false;
      if (filterMode === 'rejected' && h.verificationStatus !== 'Rejected') return false;
      if (!q) return true;
      return (
        h.hospitalName.toLowerCase().includes(q) ||
        h.registrationNumber.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.location.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q)
      );
    });
  }, [hospitals, filterMode, searchQuery]);

  const handleViewDoc = async (hospital: HospitalProfile, docType: 'registration' | 'supporting') => {
    const key = `${hospital.hospitalId}-${docType}`;
    setLoadingDocKey(key);
    setError(null);
    try {
      const result = await fetchAuthorizedBlobUrl(
        `/api/admin/hospitals/${hospital.hospitalId}/document/${docType}`,
      );
      const fileName =
        docType === 'registration'
          ? hospital.documentOriginalName
          : hospital.supportingDocumentOriginalName || 'supporting-document';
      setPreview((curr) => {
        if (curr) URL.revokeObjectURL(curr.blobUrl);
        return {
          title:
            docType === 'registration'
              ? `${hospital.hospitalName} · Registration Certificate`
              : `${hospital.hospitalName} · Supporting Document`,
          subtitle: `${hospital.hospitalId} · Reg #${hospital.registrationNumber}`,
          fileName,
          blobUrl: result.blobUrl,
          contentType: result.contentType,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open hospital document.');
    } finally {
      setLoadingDocKey(null);
    }
  };

  const handleApprove = async (hospital: HospitalProfile) => {
    setProcessingId(hospital.hospitalId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; hospital: HospitalProfile }>(
        `/api/admin/hospitals/${hospital.hospitalId}/verify`,
        {
          method: 'PATCH',
          body: { decision: 'Approved' },
        },
      );
      setHospitals((prev) =>
        prev.map((item) => (item.hospitalId === hospital.hospitalId ? data.hospital : item)),
      );
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve hospital.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectModalHospital) return;
    if (rejectionReason.trim().length < 5) {
      setRejectError('Please provide a clear rejection reason (at least 5 characters).');
      return;
    }

    setProcessingId(rejectModalHospital.hospitalId);
    setRejectError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; hospital: HospitalProfile }>(
        `/api/admin/hospitals/${rejectModalHospital.hospitalId}/verify`,
        {
          method: 'PATCH',
          body: { decision: 'Rejected', rejectionReason: rejectionReason.trim() },
        },
      );
      setHospitals((prev) =>
        prev.map((item) =>
          item.hospitalId === rejectModalHospital.hospitalId ? data.hospital : item,
        ),
      );
      setRejectModalHospital(null);
      setRejectionReason('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setRejectError(err.message);
      else setRejectError('Unable to reject hospital application.');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = hospitals.filter((h) => h.verificationStatus === 'Pending Verification').length;
  const approvedCount = hospitals.filter((h) => h.verificationStatus === 'Approved').length;
  const rejectedCount = hospitals.filter((h) => h.verificationStatus === 'Rejected').length;

  return (
    <WorkspaceLayout
      currentPath="/admin/hospitals"
      pageTitle="Hospital Verification & Approvals"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          <span className="font-mono tabular-nums text-amber-700">{pendingCount} Pending</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-emerald-700">{approvedCount} Approved</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-red-700">{rejectedCount} Rejected</span>
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
          Hospital Applications &amp; Certificate Review
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Inspect each hospital&apos;s uploaded registration certificate before approving. Approved
          hospitals immediately unlock their Hospital Dashboard and become selectable in blood
          request forms.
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
            onClick={loadHospitals}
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

      {/* Filter Tabs & Search */}
      <section className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'rejected', label: `Rejected (${rejectedCount})` },
              { id: 'all', label: `All (${hospitals.length})` },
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
            placeholder="Search hospital, license no., city..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#991B1B] focus:outline-none"
          />
        </div>
      </section>

      <section className="mt-6 space-y-4">
        {loading ? (
          Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="surface-3d h-40 animate-pulse rounded-2xl p-6" />
          ))
        ) : filteredHospitals.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold text-slate-950">
              No hospitals match this filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Switch tabs or wait for new hospitals to submit their registration certificates.
            </p>
          </div>
        ) : (
          filteredHospitals.map((hospital) => (
            <article key={hospital.hospitalId} className="surface-3d rounded-2xl p-6">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                <div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                    <span className="font-mono font-semibold text-slate-800">
                      {hospital.hospitalId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700">
                      Reg #{hospital.registrationNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        hospital.verificationStatus === 'Approved'
                          ? 'text-emerald-700'
                          : hospital.verificationStatus === 'Rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {hospital.verificationStatus}
                    </span>
                  </p>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-slate-950">
                    {hospital.hospitalName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleViewDoc(hospital, 'registration')}
                    disabled={loadingDocKey === `${hospital.hospitalId}-registration`}
                    className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60"
                  >
                    {loadingDocKey === `${hospital.hospitalId}-registration` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Registration Certificate</span>
                  </button>

                  {hospital.hasSupportingDocument && (
                    <button
                      type="button"
                      onClick={() => handleViewDoc(hospital, 'supporting')}
                      disabled={loadingDocKey === `${hospital.hospitalId}-supporting`}
                      className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Supporting Doc</span>
                    </button>
                  )}

                  {hospital.verificationStatus !== 'Approved' && (
                    <button
                      type="button"
                      onClick={() => handleApprove(hospital)}
                      disabled={processingId === hospital.hospitalId}
                      className="btn-crimson-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {processingId === hospital.hospitalId ? 'Approving...' : 'Approve'}
                      </span>
                    </button>
                  )}

                  {hospital.verificationStatus !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRejectModalHospital(hospital);
                        setRejectionReason('');
                        setRejectError(null);
                      }}
                      disabled={processingId === hospital.hospitalId}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="font-medium text-slate-400">Authorized Representative</p>
                  <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                    <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{hospital.representativeName}</span>
                  </p>
                  <p className="mt-0.5 text-slate-500">{hospital.email}</p>
                </div>

                <div>
                  <p className="font-medium text-slate-400">Location &amp; Address</p>
                  <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                    <MapPin className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                    <span>
                      {hospital.location}, {hospital.city}
                    </span>
                  </p>
                  <p className="mt-0.5 text-slate-500">{hospital.address}</p>
                </div>

                <div>
                  <p className="font-medium text-slate-400">Contact &amp; Applied</p>
                  <p className="mt-0.5 flex items-center gap-1 font-mono tabular-nums text-slate-900">
                    <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{hospital.phone}</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                    {formatDateTime(hospital.createdAt)}
                  </p>
                </div>

                <div>
                  <p className="font-medium text-slate-400">Certificate File</p>
                  <p className="mt-0.5 truncate text-slate-900">{hospital.documentOriginalName}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {formatFileSize(hospital.documentFileSize)}
                    {hospital.verificationDate
                      ? ` · Reviewed ${formatDateTime(hospital.verificationDate)}`
                      : ''}
                  </p>
                </div>
              </div>

              {hospital.rejectionReason && (
                <p className="mt-3 rounded-xl border border-red-100 bg-red-50/70 px-3.5 py-2 text-xs text-red-800">
                  <span className="font-semibold">Rejection Reason: </span>
                  {hospital.rejectionReason}
                </p>
              )}
            </article>
          ))
        )}
      </section>

      <PrivateDocumentModal preview={preview} onClose={closePreview} />

      {/* Reject Hospital Modal */}
      {rejectModalHospital && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reject Hospital Registration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Reject Hospital Registration
                </h3>
                <p className="text-xs text-slate-500">
                  {rejectModalHospital.hospitalName} ({rejectModalHospital.registrationNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalHospital(null)}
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
                  htmlFor="hosp-rej-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Reason for Rejection <span className="text-[#991B1B]">*</span>
                </label>
                <textarea
                  id="hosp-rej-reason"
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Registration certificate license number does not match submitted form details."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setRejectModalHospital(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === rejectModalHospital.hospitalId}
                  className="rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {processingId === rejectModalHospital.hospitalId
                    ? 'Rejecting...'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
