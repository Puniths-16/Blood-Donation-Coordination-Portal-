import {
  AlertCircle,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Phone,
  RefreshCw,
  Search,
  Tag,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DonorMatchingModal } from '../components/DonorMatchingModal.tsx';
import { RequestStatusTimeline } from '../components/RequestStatusTimeline.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatDate, getPriorityTextClass } from '../lib/clinicalRules.ts';
import type { ExtendedBloodRequest, RequestPriority } from '../types/user.ts';

interface HospitalRequestsPageProps {
  onNavigate: (path: string) => void;
}

type StatusFilter = 'all' | 'pending' | 'matching' | 'accepted' | 'completed' | 'rejected';

export function HospitalRequestsPage({ onNavigate }: HospitalRequestsPageProps) {
  const [requests, setRequests] = useState<ExtendedBloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<RequestPriority | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Action states
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectModalReq, setRejectModalReq] = useState<ExtendedBloodRequest | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Donor Matching Modal
  const [matchingModalReq, setMatchingModalReq] = useState<ExtendedBloodRequest | null>(null);

  // Complete Request Modal (+ optional Donation History recording)
  const [completeModalReq, setCompleteModalReq] = useState<ExtendedBloodRequest | null>(null);
  const [completeRemarks, setCompleteRemarks] = useState('');
  const [recordDonation, setRecordDonation] = useState(true);
  const [completeDonorId, setCompleteDonorId] = useState('');
  const [completeDonationDate, setCompleteDonationDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [completeUnitsDonated, setCompleteUnitsDonated] = useState('1');
  const [completeError, setCompleteError] = useState<string | null>(null);

  // Rare / Limited-Availability Classification Modal
  const [rareModalReq, setRareModalReq] = useState<ExtendedBloodRequest | null>(null);
  const [rareToggle, setRareToggle] = useState(true);
  const [rareFeeAmount, setRareFeeAmount] = useState('500');
  const [rareReasonText, setRareReasonText] = useState('');
  const [rareError, setRareError] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ requests: ExtendedBloodRequest[] }>('/api/hospital/requests');
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned blood requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (
        statusFilter === 'pending' &&
        r.requestStatus !== 'Hospital Verification' &&
        r.requestStatus !== 'Created'
      ) {
        return false;
      }
      if (
        statusFilter === 'matching' &&
        !['Verified', 'Matching', 'No Matching Donors'].includes(r.requestStatus)
      ) {
        return false;
      }
      if (statusFilter === 'accepted' && r.requestStatus !== 'Donor Accepted') return false;
      if (statusFilter === 'completed' && r.requestStatus !== 'Completed') return false;
      if (statusFilter === 'rejected' && r.requestStatus !== 'Rejected') return false;
      if (priorityFilter !== 'all' && r.requestPriority !== priorityFilter) return false;
      if (!q) return true;
      return (
        r.requestId.toLowerCase().includes(q) ||
        r.patientReference.toLowerCase().includes(q) ||
        r.bloodGroup.toLowerCase().includes(q) ||
        r.bloodComponent.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, priorityFilter, searchQuery]);

  const handleVerifyRequest = async (requestId: string) => {
    setProcessingId(requestId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: ExtendedBloodRequest }>(
        `/api/hospital/requests/${requestId}/verify`,
        {
          method: 'PATCH',
          body: { decision: 'Verified' },
        },
      );
      setRequests((prev) =>
        prev.map((item) => (item.requestId === requestId ? data.request : item)),
      );
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify blood request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectModalReq) return;
    if (rejectRemarks.trim().length < 5) {
      setRejectError('Please provide a clear rejection reason (at least 5 characters).');
      return;
    }

    setProcessingId(rejectModalReq.requestId);
    setRejectError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: ExtendedBloodRequest }>(
        `/api/hospital/requests/${rejectModalReq.requestId}/verify`,
        {
          method: 'PATCH',
          body: { decision: 'Rejected', remarks: rejectRemarks.trim() },
        },
      );
      setRequests((prev) =>
        prev.map((item) =>
          item.requestId === rejectModalReq.requestId ? data.request : item,
        ),
      );
      setRejectModalReq(null);
      setRejectRemarks('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setRejectError(err.message);
      else setRejectError('Unable to reject request.');
    } finally {
      setProcessingId(null);
    }
  };

  const openCompleteModal = (reqItem: ExtendedBloodRequest) => {
    const accepted = reqItem.donorResponses?.filter((d) => d.responseStatus === 'Accepted') ?? [];
    setCompleteModalReq(reqItem);
    setCompleteRemarks('');
    setCompleteError(null);
    setRecordDonation(accepted.length > 0);
    setCompleteDonorId(accepted[0]?.donorId ?? '');
    setCompleteDonationDate(new Date().toISOString().slice(0, 10));
    setCompleteUnitsDonated(String(Math.min(reqItem.unitsRequired, 2)));
  };

  const openRareModal = (reqItem: ExtendedBloodRequest) => {
    setRareModalReq(reqItem);
    setRareToggle(reqItem.isRareOrLimited ? true : true);
    setRareFeeAmount(String(reqItem.coordinationFeeAmount > 0 ? reqItem.coordinationFeeAmount : 500));
    setRareReasonText(
      reqItem.rareReason ??
        (['AB-', 'B-', 'O-', 'A-'].includes(reqItem.bloodGroup)
          ? `Rare Rh-negative blood group (${reqItem.bloodGroup}) requiring priority regional donor outreach.`
          : 'Limited eligible donor availability requiring extended administrative coordination.'),
    );
    setRareError(null);
  };

  const handleRareSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rareModalReq) return;
    setProcessingId(rareModalReq.requestId);
    setRareError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: ExtendedBloodRequest }>(
        `/api/hospital/requests/${rareModalReq.requestId}/rare-flag`,
        {
          method: 'PATCH',
          body: {
            isRareOrLimited: rareToggle,
            coordinationFeeAmount: rareToggle ? Number(rareFeeAmount) : 0,
            rareReason: rareToggle ? rareReasonText.trim() : '',
          },
        },
      );
      setRequests((prev) =>
        prev.map((item) => (item.requestId === rareModalReq.requestId ? data.request : item)),
      );
      setRareModalReq(null);
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setRareError(err.message);
      else setRareError('Unable to update rare/limited classification.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCompleteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!completeModalReq) return;

    setProcessingId(completeModalReq.requestId);
    setCompleteError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: ExtendedBloodRequest }>(
        `/api/hospital/requests/${completeModalReq.requestId}/complete`,
        {
          method: 'PATCH',
          body: {
            remarks: completeRemarks.trim(),
            recordDonation: recordDonation && Boolean(completeDonorId),
            donorId: recordDonation ? completeDonorId : undefined,
            donationDate: recordDonation ? completeDonationDate : undefined,
            unitsDonated: recordDonation ? Number(completeUnitsDonated) : undefined,
          },
        },
      );
      setRequests((prev) =>
        prev.map((item) =>
          item.requestId === completeModalReq.requestId ? data.request : item,
        ),
      );
      setCompleteModalReq(null);
      setCompleteRemarks('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setCompleteError(err.message);
      else setCompleteError('Unable to mark request as completed.');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = requests.filter(
    (r) => r.requestStatus === 'Hospital Verification' || r.requestStatus === 'Created',
  ).length;
  const matchingCount = requests.filter((r) =>
    ['Verified', 'Matching', 'No Matching Donors'].includes(r.requestStatus),
  ).length;
  const acceptedCount = requests.filter((r) => r.requestStatus === 'Donor Accepted').length;
  const completedCount = requests.filter((r) => r.requestStatus === 'Completed').length;
  const rejectedCount = requests.filter((r) => r.requestStatus === 'Rejected').length;

  return (
    <WorkspaceLayout
      currentPath="/hospital/requests"
      pageTitle="Assigned Blood Requests"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          <span>Facility-Scoped Coordination Queue</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-amber-700">{pendingCount} Awaiting</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-[#991B1B]">
            {matchingCount} Matching Ready
          </span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-emerald-700">
            {acceptedCount} Donor Accepted
          </span>
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
          Blood Request Verification &amp; Donor Matching
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Only blood requests assigned to your verified hospital appear here. Verify incoming
          requests, run rule-based donor matching with 100-point ranking, notify eligible donors,
          and confirm completion.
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
            onClick={loadRequests}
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

      {/* Filter & Search Bar */}
      <section className="mt-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'all', label: `All (${requests.length})` },
              { id: 'pending', label: `Awaiting (${pendingCount})` },
              { id: 'matching', label: `Verified / Matching (${matchingCount})` },
              { id: 'accepted', label: `Donor Accepted (${acceptedCount})` },
              { id: 'completed', label: `Completed (${completedCount})` },
              { id: 'rejected', label: `Rejected (${rejectedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as RequestPriority | 'all')}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="all">All Priorities</option>
            <option value="Critical">Critical (0–1d)</option>
            <option value="Urgent">Urgent (2–3d)</option>
            <option value="Moderate">Moderate (4–7d)</option>
            <option value="Normal">Normal (&gt;7d)</option>
            <option value="Past Due">Past Due</option>
          </select>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, patient, group..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#991B1B] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Requests List */}
      <section className="mt-6 space-y-5">
        {loading ? (
          Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="surface-3d h-44 animate-pulse rounded-2xl p-6" />
          ))
        ) : filteredRequests.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold text-slate-950">
              No assigned blood requests match this view
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Blood requests submitted to your hospital will show up here automatically.
            </p>
          </div>
        ) : (
          filteredRequests.map((reqItem) => {
            const canVerify =
              reqItem.requestStatus === 'Hospital Verification' ||
              reqItem.requestStatus === 'Created';
            const canMatch = [
              'Verified',
              'Matching',
              'Donor Accepted',
              'No Matching Donors',
            ].includes(reqItem.requestStatus);
            const canComplete = ['Donor Accepted', 'Matching', 'Verified'].includes(
              reqItem.requestStatus,
            );
            const acceptedResponses =
              reqItem.donorResponses?.filter((d) => d.responseStatus === 'Accepted') ?? [];

            return (
              <article key={reqItem.requestId} className="surface-3d rounded-2xl p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">
                        {reqItem.requestId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-bold ${getPriorityTextClass(reqItem.requestPriority)}`}>
                        {reqItem.requestPriority} Priority
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          ['Verified', 'Donor Accepted', 'Completed'].includes(reqItem.requestStatus)
                            ? 'text-emerald-700'
                            : reqItem.requestStatus === 'Rejected' ||
                                reqItem.requestStatus === 'Cancelled'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {reqItem.requestStatus}
                      </span>
                      {reqItem.donorMatchStats && reqItem.donorMatchStats.notifiedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {reqItem.donorMatchStats.notifiedCount} notified ·{' '}
                            {reqItem.donorMatchStats.acceptedCount} accepted
                          </span>
                        </>
                      )}
                    </p>

                    <h3 className="mt-1.5 flex flex-wrap items-center gap-x-2.5 font-display text-lg font-bold text-slate-950">
                      <span className="font-mono text-[#991B1B]">{reqItem.bloodGroup}</span>
                      <span>{reqItem.bloodComponent}</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-600">
                        ({reqItem.unitsRequired} {reqItem.unitsRequired === 1 ? 'unit' : 'units'})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {canVerify && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleVerifyRequest(reqItem.requestId)}
                          disabled={processingId === reqItem.requestId}
                          className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {processingId === reqItem.requestId ? 'Verifying...' : 'Verify Request'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModalReq(reqItem);
                            setRejectRemarks('');
                            setRejectError(null);
                          }}
                          disabled={processingId === reqItem.requestId}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {canMatch && (
                      <button
                        type="button"
                        onClick={() => setMatchingModalReq(reqItem)}
                        className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Find &amp; Notify Donors</span>
                      </button>
                    )}

                    {!['Completed', 'Cancelled', 'Rejected'].includes(reqItem.requestStatus) && (
                      <button
                        type="button"
                        onClick={() => openRareModal(reqItem)}
                        className="btn-secondary-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        <Tag className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                        <span>
                          {reqItem.isRareOrLimited ? 'Edit Rare / Fee' : 'Flag Rare / Limited'}
                        </span>
                      </button>
                    )}

                    {canComplete && (
                      <button
                        type="button"
                        onClick={() => openCompleteModal(reqItem)}
                        className="btn-secondary-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        <CheckCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Mark Completed</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-medium text-slate-400">Patient / Case Reference</p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {reqItem.patientReference}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Requester</p>
                    <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                      <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{reqItem.requesterName}</span>
                    </p>
                    <p className="mt-0.5 text-slate-500">{reqItem.requesterEmail}</p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Required Date</p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900">
                      <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{formatDate(reqItem.requiredDate)}</span>
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                      {reqItem.daysRemaining < 0
                        ? `${Math.abs(reqItem.daysRemaining)}d past date`
                        : reqItem.daysRemaining === 0
                          ? 'Required today'
                          : `${reqItem.daysRemaining}d remaining`}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Contact &amp; City</p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono tabular-nums text-slate-900">
                      <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{reqItem.contactNumber}</span>
                    </p>
                    <p className="mt-0.5 text-slate-500">{reqItem.location}</p>
                  </div>
                </div>

                {reqItem.additionalInfo && (
                  <p className="mt-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Requester Notes: </span>
                    {reqItem.additionalInfo}
                  </p>
                )}

                {/* Rare / Limited-Availability & Sandbox Coordination Fee Status */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <CreditCard className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                    {reqItem.isRareOrLimited ? (
                      <>
                        <span className="font-semibold text-[#991B1B]">
                          Rare / Limited-Availability
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          ₹{reqItem.coordinationFeeAmount.toLocaleString('en-IN')} Sandbox
                          Coordination Fee
                        </span>
                        {reqItem.rareReason && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-600">{reqItem.rareReason}</span>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-emerald-700">
                          Standard Request · Free (₹0)
                        </span>
                        {(['AB-', 'B-', 'O-', 'A-'].includes(reqItem.bloodGroup) ||
                          reqItem.requestStatus === 'No Matching Donors') && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700">
                              Rare blood group / limited supply detected — may be classified if
                              needed
                            </span>
                          </>
                        )}
                      </>
                    )}
                  </div>

                  {reqItem.isRareOrLimited && (
                    <div className="font-mono text-[11px] font-semibold tabular-nums">
                      {reqItem.latestPayment ? (
                        <span
                          className={
                            reqItem.latestPayment.paymentStatus === 'Successful'
                              ? 'text-emerald-700'
                              : reqItem.latestPayment.paymentStatus === 'Pending'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          Payment {reqItem.latestPayment.paymentStatus} (
                          {reqItem.latestPayment.transactionId})
                        </span>
                      ) : (
                        <span className="text-slate-500">Awaiting requester sandbox payment</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Accepted Donors Clinical Coordination Summary */}
                {acceptedResponses.length > 0 && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
                    <p className="font-semibold text-emerald-950">
                      Accepted Voluntary Donor{acceptedResponses.length === 1 ? '' : 's'} (
                      {acceptedResponses.length})
                    </p>
                    <div className="mt-2 space-y-2">
                      {acceptedResponses.map((d) => (
                        <div
                          key={d.responseId}
                          className="flex flex-col justify-between gap-1 border-t border-emerald-200/70 pt-2 first:border-t-0 first:pt-0 sm:flex-row sm:items-center"
                        >
                          <div>
                            <span className="font-semibold text-slate-950">{d.donorName}</span>{' '}
                            <span className="font-mono font-semibold text-[#991B1B]">
                              ({d.donorBloodGroup})
                            </span>{' '}
                            · <span>{d.donorLocation}</span> ·{' '}
                            <span className="font-mono tabular-nums">{d.donorContact}</span>
                            {d.responseNote && (
                              <p className="mt-0.5 text-slate-700">Donor Note: {d.responseNote}</p>
                            )}
                          </div>
                          <div className="shrink-0 font-mono text-[11px] tabular-nums text-slate-600">
                            Score {d.matchingScore}/100 · Last Donation:{' '}
                            {d.donorLastDonationDate
                              ? formatDate(d.donorLastDonationDate)
                              : 'None recorded'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Interactive Request Tracking Timeline */}
                <RequestStatusTimeline
                  currentStatus={reqItem.requestStatus}
                  requestPriority={reqItem.requestPriority}
                  statusHistory={reqItem.statusHistory}
                />
              </article>
            );
          })
        )}
      </section>

      {/* Donor Matching Engine Modal */}
      {matchingModalReq && (
        <DonorMatchingModal
          request={matchingModalReq}
          onClose={() => setMatchingModalReq(null)}
          onNotified={(updatedRequest, message) => {
            setRequests((prev) =>
              prev.map((item) =>
                item.requestId === updatedRequest.requestId ? updatedRequest : item,
              ),
            );
            setMatchingModalReq(null);
            setStatusMessage(message);
          }}
        />
      )}

      {/* Reject Request Modal */}
      {rejectModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reject Blood Request"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Reject Blood Request
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {rejectModalReq.requestId} · {rejectModalReq.bloodGroup}{' '}
                  {rejectModalReq.bloodComponent}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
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
                <label htmlFor="rej-remarks" className="block text-xs font-semibold text-slate-700">
                  Reason for Rejection <span className="text-[#991B1B]">*</span>
                </label>
                <textarea
                  id="rej-remarks"
                  rows={3}
                  value={rejectRemarks}
                  onChange={(e) => setRejectRemarks(e.target.value)}
                  placeholder="e.g. Patient case ID could not be matched at hospital blood bank desk."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setRejectModalReq(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === rejectModalReq.requestId}
                  className="rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {processingId === rejectModalReq.requestId ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rare / Limited-Availability Classification Modal */}
      {rareModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Classify Rare or Limited-Availability Request"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Rare / Limited-Availability Classification
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {rareModalReq.requestId} · {rareModalReq.bloodGroup}{' '}
                  {rareModalReq.bloodComponent}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRareModalReq(null)}
                aria-label="Close classification modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {rareError && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {rareError}
              </p>
            )}

            <form onSubmit={handleRareSubmit} className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs text-slate-700">
                Normal blood requests stay strictly free (₹0). Use this classification only for rare
                blood groups or low-supply requests requiring administrative coordination service
                fees. Voluntary donors are never paid for blood.
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRareToggle(true)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    rareToggle
                      ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Rare / Limited-Availability
                </button>
                <button
                  type="button"
                  onClick={() => setRareToggle(false)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    !rareToggle
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Standard Free (₹0)
                </button>
              </div>

              {rareToggle && (
                <>
                  <div>
                    <label
                      htmlFor="rare-fee"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Sandbox Coordination / Service Fee (INR, ₹100 – ₹5,000)
                    </label>
                    <input
                      id="rare-fee"
                      type="number"
                      min={100}
                      max={5000}
                      step={50}
                      required
                      value={rareFeeAmount}
                      onChange={(e) => setRareFeeAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="rare-reason"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Availability / Clinical Justification <span className="text-[#991B1B]">*</span>
                    </label>
                    <textarea
                      id="rare-reason"
                      rows={3}
                      required
                      value={rareReasonText}
                      onChange={(e) => setRareReasonText(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setRareModalReq(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === rareModalReq.requestId}
                  className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {processingId === rareModalReq.requestId ? 'Saving...' : 'Save Classification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Request Completed Modal (+ Optional Verified Donation History Entry) */}
      {completeModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mark Blood Request Completed"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Confirm Request Completion
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {completeModalReq.requestId} · {completeModalReq.bloodGroup}{' '}
                  {completeModalReq.bloodComponent}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompleteModalReq(null)}
                aria-label="Close completion modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {completeError && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {completeError}
              </p>
            )}

            <form onSubmit={handleCompleteSubmit} className="mt-4 space-y-4">
              {(completeModalReq.donorResponses?.filter((d) => d.responseStatus === 'Accepted')
                .length ?? 0) > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-emerald-950">
                    <input
                      type="checkbox"
                      checked={recordDonation}
                      onChange={(e) => setRecordDonation(e.target.checked)}
                      className="h-4 w-4 rounded border-emerald-400 text-[#991B1B]"
                    />
                    <span>Record verified donation in Donor&apos;s Donation History</span>
                  </label>

                  {recordDonation && (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label
                          htmlFor="comp-donor"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          Accepted Voluntary Donor
                        </label>
                        <select
                          id="comp-donor"
                          value={completeDonorId}
                          onChange={(e) => setCompleteDonorId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                        >
                          {completeModalReq.donorResponses
                            ?.filter((d) => d.responseStatus === 'Accepted')
                            .map((d) => (
                              <option key={d.donorId} value={d.donorId}>
                                {d.donorName} ({d.donorBloodGroup}) — {d.donorLocation}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="comp-date"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Donation Date
                          </label>
                          <input
                            id="comp-date"
                            type="date"
                            max={new Date().toISOString().slice(0, 10)}
                            value={completeDonationDate}
                            onChange={(e) => setCompleteDonationDate(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="comp-units"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Units Donated
                          </label>
                          <input
                            id="comp-units"
                            type="number"
                            min={1}
                            max={10}
                            value={completeUnitsDonated}
                            onChange={(e) => setCompleteUnitsDonated(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="complete-remarks"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Hospital Coordination Remarks (Optional)
                </label>
                <textarea
                  id="complete-remarks"
                  rows={3}
                  value={completeRemarks}
                  onChange={(e) => setCompleteRemarks(e.target.value)}
                  placeholder="e.g. Blood unit requirement fulfilled at hospital blood bank desk."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCompleteModalReq(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingId === completeModalReq.requestId}
                  className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {processingId === completeModalReq.requestId
                    ? 'Completing...'
                    : 'Confirm Completion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
