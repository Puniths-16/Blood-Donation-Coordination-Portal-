import {
  AlertCircle,
  Clock,
  Droplets,
  Eye,
  Loader2,
  LogOut,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  PrivateDocumentModal,
  type PrivateDocPreview,
} from '../components/PrivateDocumentModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { fetchAuthorizedBlobUrl } from '../lib/api.ts';
import { formatDateTime } from '../lib/clinicalRules.ts';

interface HospitalPendingGatePageProps {
  onNavigate: (path: string) => void;
}

export function HospitalPendingGatePage({ onNavigate }: HospitalPendingGatePageProps) {
  const { hospital, refreshUser, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PrivateDocPreview | null>(null);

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

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    setError(null);
    try {
      await refreshUser();
    } catch {
      setError('Unable to check verification status right now.');
    } finally {
      setRefreshing(false);
    }
  };

  const handlePreviewCert = async (docType: 'registration' | 'supporting') => {
    if (!hospital) return;
    setLoadingDoc(true);
    setError(null);
    try {
      const result = await fetchAuthorizedBlobUrl(`/api/hospital/documents/${docType}`);
      const fileName =
        docType === 'registration'
          ? hospital.documentOriginalName
          : hospital.supportingDocumentOriginalName || 'supporting-document';
      setPreview((curr) => {
        if (curr) URL.revokeObjectURL(curr.blobUrl);
        return {
          title:
            docType === 'registration'
              ? 'Hospital Registration Certificate'
              : 'Supporting Blood Bank Document',
          subtitle: `${hospital.hospitalName} · Reg #${hospital.registrationNumber}`,
          fileName,
          blobUrl: result.blobUrl,
          contentType: result.contentType,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open uploaded document.');
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    onNavigate('/');
  };

  if (!hospital) return null;

  const isRejected = hospital.verificationStatus === 'Rejected';

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-b from-[#B91C1C] to-[#7F1D1D] text-white">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-bold text-slate-950">
              Blood Donation Portal
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="btn-secondary-3d inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>

        <section className="surface-3d rounded-2xl p-7 sm:p-9">
          <div className="flex items-start gap-4">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                isRejected ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isRejected ? (
                <XCircle className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Clock className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <div>
              <p
                className={`text-xs font-semibold ${
                  isRejected ? 'text-red-700' : 'text-amber-700'
                }`}
              >
                Status: {hospital.verificationStatus}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-950">
                {isRejected
                  ? 'Hospital Registration Not Approved'
                  : 'Hospital Verification Pending'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {isRejected
                  ? 'The portal administrator reviewed your hospital registration and could not approve access to the Hospital Dashboard.'
                  : 'Thank you for registering your facility. Access to the Hospital Dashboard, assigned blood requests, and donor blood report review remains locked until the portal administrator verifies your registration certificate.'}
              </p>
            </div>
          </div>

          {isRejected && hospital.rejectionReason && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
                Administrator Rejection Reason
              </p>
              <p className="mt-1">{hospital.rejectionReason}</p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <dl className="mt-6 divide-y divide-slate-100 border-t border-slate-200 text-sm">
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Hospital ID</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900 sm:col-span-2">
                {hospital.hospitalId}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Hospital Name</dt>
              <dd className="font-semibold text-slate-950 sm:col-span-2">
                {hospital.hospitalName}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Registration No.</dt>
              <dd className="font-mono text-slate-900 sm:col-span-2">
                {hospital.registrationNumber}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Representative</dt>
              <dd className="text-slate-900 sm:col-span-2">{hospital.representativeName}</dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Location</dt>
              <dd className="text-slate-900 sm:col-span-2">
                {hospital.address}, {hospital.location}, {hospital.city}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3">
              <dt className="font-medium text-slate-500">Submitted On</dt>
              <dd className="font-mono text-xs tabular-nums text-slate-700 sm:col-span-2">
                {formatDateTime(hospital.createdAt)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePreviewCert('registration')}
                disabled={loadingDoc}
                className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {loadingDoc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>View Submitted Certificate</span>
              </button>
              {hospital.hasSupportingDocument && (
                <button
                  type="button"
                  onClick={() => handlePreviewCert('supporting')}
                  disabled={loadingDoc}
                  className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Supporting Doc</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={refreshing}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Checking Status...' : 'Check Approval Status'}</span>
            </button>
          </div>
        </section>
      </div>

      <PrivateDocumentModal preview={preview} onClose={closePreview} />
    </div>
  );
}
