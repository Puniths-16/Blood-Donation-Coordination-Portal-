import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  MapPin,
  Pencil,
  Phone,
  PlusCircle,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { RequestStatusTimeline } from '../components/RequestStatusTimeline.tsx';
import { SandboxPaymentModal } from '../components/SandboxPaymentModal.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  formatDate,
  getPriorityTextClass,
  previewRequestPriority,
} from '../lib/clinicalRules.ts';
import type { BloodComponent, BloodGroup, BloodRequest } from '../types/user.ts';

interface MyRequestsPageProps {
  onNavigate: (path: string) => void;
}

type FilterMode = 'all' | 'active' | 'cancelled';

export function MyRequestsPage({ onNavigate }: MyRequestsPageProps) {
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline cancel confirmation state (no window.confirm)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Edit modal state
  const [editingRequest, setEditingRequest] = useState<BloodRequest | null>(null);
  const [editPatientRef, setEditPatientRef] = useState('');
  const [editBloodGroup, setEditBloodGroup] = useState<BloodGroup>('O+');
  const [editComponent, setEditComponent] = useState<BloodComponent>('Whole Blood');
  const [editUnits, setEditUnits] = useState('1');
  const [editHospitalName, setEditHospitalName] = useState('');
  const [editHospitalLocation, setEditHospitalLocation] = useState('');
  const [editRequiredDate, setEditRequiredDate] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Sandbox Coordination Payment Modal & Pending Resolution
  const [paymentModalReq, setPaymentModalReq] = useState<BloodRequest | null>(null);
  const [resolvingPaymentId, setResolvingPaymentId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ requests: BloodRequest[] }>('/api/requests/mine');
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your blood requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((reqItem) => {
      if (filterMode === 'active') {
        if (['Completed', 'Cancelled', 'Rejected'].includes(reqItem.requestStatus)) return false;
      } else if (filterMode === 'cancelled') {
        if (reqItem.requestStatus !== 'Cancelled') return false;
      }
      if (!q) return true;
      return (
        reqItem.requestId.toLowerCase().includes(q) ||
        reqItem.patientReference.toLowerCase().includes(q) ||
        reqItem.hospitalName.toLowerCase().includes(q) ||
        reqItem.bloodGroup.toLowerCase().includes(q) ||
        reqItem.bloodComponent.toLowerCase().includes(q) ||
        reqItem.location.toLowerCase().includes(q)
      );
    });
  }, [requests, filterMode, searchQuery]);

  const editPriorityPreview = useMemo(() => {
    if (!editRequiredDate) return null;
    return previewRequestPriority(editRequiredDate);
  }, [editRequiredDate]);

  const openEditModal = (reqItem: BloodRequest) => {
    setEditingRequest(reqItem);
    setEditPatientRef(reqItem.patientReference);
    setEditBloodGroup(reqItem.bloodGroup);
    setEditComponent(reqItem.bloodComponent);
    setEditUnits(String(reqItem.unitsRequired));
    setEditHospitalName(reqItem.hospitalName);
    setEditHospitalLocation(reqItem.hospitalLocation);
    setEditRequiredDate(reqItem.requiredDate);
    setEditLocation(reqItem.location);
    setEditContact(reqItem.contactNumber);
    setEditNotes(reqItem.additionalInfo ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingRequest) return;
    setSavingEdit(true);
    setEditError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: BloodRequest }>(
        `/api/requests/${editingRequest.requestId}`,
        {
          method: 'PUT',
          body: {
            patientReference: editPatientRef.trim(),
            bloodGroup: editBloodGroup,
            bloodComponent: editComponent,
            unitsRequired: Number(editUnits),
            hospitalId: editingRequest.hospitalId,
            hospitalName: editHospitalName.trim(),
            hospitalLocation: editHospitalLocation.trim(),
            isUnlistedHospital: editingRequest.isUnlistedHospital,
            hospitalContact: '',
            requiredDate: editRequiredDate.trim(),
            location: editLocation.trim(),
            contactNumber: editContact.trim(),
            additionalInfo: editNotes.trim(),
          },
        },
      );
      setRequests((prev) =>
        prev.map((item) => (item.requestId === data.request.requestId ? data.request : item)),
      );
      setEditingRequest(null);
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setEditError(err.message);
      } else {
        setEditError('Unable to update this blood request.');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmCancel = async (requestId: string) => {
    setCancellingId(requestId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: BloodRequest }>(
        `/api/requests/${requestId}/cancel`,
        { method: 'PATCH' },
      );
      setRequests((prev) =>
        prev.map((item) => (item.requestId === data.request.requestId ? data.request : item)),
      );
      setConfirmCancelId(null);
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel this blood request.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleResolvePendingPayment = async (
    paymentId: string,
    nextStatus: 'Successful' | 'Failed',
  ) => {
    setResolvingPaymentId(paymentId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; request: BloodRequest }>(
        `/api/payments/${paymentId}/resolve`,
        {
          method: 'PATCH',
          body: { status: nextStatus },
        },
      );
      setRequests((prev) =>
        prev.map((item) => (item.requestId === data.request.requestId ? data.request : item)),
      );
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update sandbox payment status.');
    } finally {
      setResolvingPaymentId(null);
    }
  };

  const activeCount = requests.filter(
    (r) => !['Completed', 'Cancelled', 'Rejected'].includes(r.requestStatus),
  ).length;
  const cancelledCount = requests.filter((r) => r.requestStatus === 'Cancelled').length;

  return (
    <WorkspaceLayout
      currentPath="/requests"
      pageTitle="My Blood Requests"
      onNavigate={onNavigate}
    >
      {/* Header Bar */}
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {requests.length} Total
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold tabular-nums text-emerald-700">
                {activeCount} Open
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">{cancelledCount} Cancelled</span>
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              Submitted Blood Requests
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Track your requests, update open details, or cancel requests that are no longer
              needed. Request priority updates dynamically from the required date.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/requests/new')}
            className="btn-crimson-3d inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>New Blood Request</span>
          </button>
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
      <section className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'all', label: `All (${requests.length})` },
              { id: 'active', label: `Active (${activeCount})` },
              { id: 'cancelled', label: `Cancelled (${cancelledCount})` },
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

        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ID, hospital, patient, blood group..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
          />
        </div>
      </section>

      {/* Request Cards List */}
      <section className="mt-6 space-y-4">
        {loading ? (
          Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="surface-3d h-36 animate-pulse rounded-2xl p-6"
              aria-hidden="true"
            />
          ))
        ) : filteredRequests.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold text-slate-950">
              {requests.length === 0
                ? 'You have not submitted any blood requests yet'
                : 'No requests match your current filter'}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              {requests.length === 0
                ? 'Submit a hospital-linked blood request with your required blood group, component, and required date.'
                : 'Try switching filter tabs or clearing your search query.'}
            </p>
            {requests.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/requests/new')}
                className="btn-crimson-3d mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Create Blood Request</span>
              </button>
            )}
          </div>
        ) : (
          filteredRequests.map((reqItem) => {
            const isEditable = !['Completed', 'Cancelled', 'Rejected'].includes(
              reqItem.requestStatus,
            );
            const isConfirmingCancel = confirmCancelId === reqItem.requestId;

            return (
              <article key={reqItem.requestId} className="surface-3d rounded-2xl p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                      <span className="font-mono font-semibold tabular-nums text-slate-800">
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
                            {reqItem.donorMatchStats.notifiedCount} donor
                            {reqItem.donorMatchStats.notifiedCount === 1 ? '' : 's'} notified
                            {reqItem.donorMatchStats.acceptedCount > 0
                              ? ` · ${reqItem.donorMatchStats.acceptedCount} accepted`
                              : ''}
                          </span>
                        </>
                      )}
                    </p>

                    <h3 className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-bold text-slate-950">
                      <span className="font-mono text-[#991B1B]">{reqItem.bloodGroup}</span>
                      <span>{reqItem.bloodComponent}</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-600">
                        ({reqItem.unitsRequired} {reqItem.unitsRequired === 1 ? 'unit' : 'units'})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {isEditable && !isConfirmingCancel && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(reqItem)}
                          className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(reqItem.requestId)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancel Request</span>
                        </button>
                      </>
                    )}

                    {isConfirmingCancel && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs">
                        <span className="font-semibold text-red-900">Confirm cancellation?</span>
                        <button
                          type="button"
                          onClick={() => handleConfirmCancel(reqItem.requestId)}
                          disabled={cancellingId === reqItem.requestId}
                          className="rounded-lg bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                        >
                          {cancellingId === reqItem.requestId ? 'Cancelling...' : 'Yes, Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                        >
                          Keep Open
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-medium text-slate-400">Patient / Reference</p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {reqItem.patientReference}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Linked Hospital</p>
                    <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" aria-hidden="true" />
                      <span>{reqItem.hospitalName}</span>
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      {reqItem.hospitalLocation}
                      {reqItem.isUnlistedHospital ? ' · Unlisted (Admin Review)' : ''}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Required Date</p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900">
                      <CalendarClock
                        className="h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>{formatDate(reqItem.requiredDate)}</span>
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                      {reqItem.daysRemaining < 0
                        ? `${Math.abs(reqItem.daysRemaining)}d past required date`
                        : reqItem.daysRemaining === 0
                          ? 'Required today'
                          : `${reqItem.daysRemaining}d remaining`}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-slate-400">Coordination Contact</p>
                    <p className="mt-0.5 flex items-center gap-1 text-slate-900">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>{reqItem.location}</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono tabular-nums text-slate-600">
                      <Phone className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>{reqItem.contactNumber}</span>
                    </p>
                  </div>
                </div>

                {reqItem.additionalInfo && (
                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Notes: </span>
                    {reqItem.additionalInfo}
                  </p>
                )}

                {/* Free vs Rare / Limited-Availability Sandbox Coordination Fee Panel */}
                <div
                  className={`mt-4 flex flex-col justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center ${
                    reqItem.isRareOrLimited
                      ? 'border-[#991B1B]/25 bg-[#FEF2F2]/60'
                      : 'border-slate-200 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="space-y-0.5">
                    {reqItem.isRareOrLimited ? (
                      <>
                        <p className="flex flex-wrap items-center gap-x-2 font-semibold text-slate-950">
                          <CreditCard className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                          <span className="text-[#991B1B]">
                            Rare / Limited-Availability Request
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            ₹{reqItem.coordinationFeeAmount.toLocaleString('en-IN')} Sandbox
                            Coordination Fee
                          </span>
                        </p>
                        <p className="text-slate-600">
                          {reqItem.rareReason ||
                            'Classified by verified hospital for rare or limited regional supply.'}{' '}
                          (Administrative service fee only — voluntary donors are never paid.)
                        </p>
                        {reqItem.latestPayment && (
                          <p className="font-mono text-[11px] tabular-nums text-slate-700">
                            Latest Sandbox Transaction: {reqItem.latestPayment.transactionId} ·{' '}
                            <span
                              className={`font-semibold ${
                                reqItem.latestPayment.paymentStatus === 'Successful'
                                  ? 'text-emerald-700'
                                  : reqItem.latestPayment.paymentStatus === 'Pending'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }`}
                            >
                              {reqItem.latestPayment.paymentStatus}
                            </span>{' '}
                            ({reqItem.latestPayment.paymentMethod})
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="flex items-center gap-2 text-slate-700">
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-semibold text-emerald-800">
                            Standard Coordination · Free (₹0)
                          </strong>{' '}
                          — No payment is required for standard blood requests.
                        </span>
                      </p>
                    )}
                  </div>

                  {reqItem.isRareOrLimited &&
                    !['Cancelled', 'Rejected', 'Completed'].includes(reqItem.requestStatus) && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {reqItem.latestPayment?.paymentStatus === 'Successful' ? (
                          <span className="font-mono text-xs font-semibold text-emerald-700">
                            Paid ({reqItem.latestPayment.transactionId})
                          </span>
                        ) : reqItem.latestPayment?.paymentStatus === 'Pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleResolvePendingPayment(
                                  reqItem.latestPayment!.paymentId,
                                  'Successful',
                                )
                              }
                              disabled={resolvingPaymentId === reqItem.latestPayment.paymentId}
                              className="btn-crimson-3d rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                            >
                              Settle as Successful
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleResolvePendingPayment(
                                  reqItem.latestPayment!.paymentId,
                                  'Failed',
                                )
                              }
                              disabled={resolvingPaymentId === reqItem.latestPayment.paymentId}
                              className="btn-secondary-3d rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                            >
                              Mark Failed
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPaymentModalReq(reqItem)}
                            className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
                          >
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {reqItem.latestPayment?.paymentStatus === 'Failed'
                                ? 'Retry Sandbox Payment'
                                : 'Pay Sandbox Coordination Fee'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                </div>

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

      {/* Edit Request Modal */}
      {editingRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Blood Request"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Edit Blood Request
                </h3>
                <p className="font-mono text-xs text-slate-500">{editingRequest.requestId}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRequest(null)}
                aria-label="Close edit modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="m-patient" className="block text-xs font-semibold text-slate-700">
                  Patient Name / Reference ID
                </label>
                <input
                  id="m-patient"
                  type="text"
                  value={editPatientRef}
                  onChange={(e) => setEditPatientRef(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="m-bg" className="block text-xs font-semibold text-slate-700">
                    Blood Group
                  </label>
                  <select
                    id="m-bg"
                    value={editBloodGroup}
                    onChange={(e) => setEditBloodGroup(e.target.value as BloodGroup)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-semibold text-slate-900"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="m-comp" className="block text-xs font-semibold text-slate-700">
                    Component
                  </label>
                  <select
                    id="m-comp"
                    value={editComponent}
                    onChange={(e) => setEditComponent(e.target.value as BloodComponent)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  >
                    {BLOOD_COMPONENTS.map((comp) => (
                      <option key={comp} value={comp}>
                        {comp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="m-units" className="block text-xs font-semibold text-slate-700">
                    Units (1–10)
                  </label>
                  <input
                    id="m-units"
                    type="number"
                    min={1}
                    max={10}
                    value={editUnits}
                    onChange={(e) => setEditUnits(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="m-hname" className="block text-xs font-semibold text-slate-700">
                    Hospital Name
                  </label>
                  <input
                    id="m-hname"
                    type="text"
                    value={editHospitalName}
                    onChange={(e) => setEditHospitalName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="m-hloc" className="block text-xs font-semibold text-slate-700">
                    Hospital Location
                  </label>
                  <input
                    id="m-hloc"
                    type="text"
                    value={editHospitalLocation}
                    onChange={(e) => setEditHospitalLocation(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="m-date" className="block text-xs font-semibold text-slate-700">
                    Required Date
                  </label>
                  <input
                    id="m-date"
                    type="date"
                    value={editRequiredDate}
                    onChange={(e) => setEditRequiredDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                  />
                  {editPriorityPreview && (
                    <p className="mt-1 text-xs font-semibold">
                      Priority:{' '}
                      <span className={getPriorityTextClass(editPriorityPreview.requestPriority)}>
                        {editPriorityPreview.requestPriority}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="m-loc" className="block text-xs font-semibold text-slate-700">
                    Coordination City
                  </label>
                  <input
                    id="m-loc"
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="m-phone" className="block text-xs font-semibold text-slate-700">
                    Contact Number
                  </label>
                  <input
                    id="m-phone"
                    type="tel"
                    value={editContact}
                    onChange={(e) => setEditContact(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="m-notes" className="block text-xs font-semibold text-slate-700">
                  Additional Information
                </label>
                <textarea
                  id="m-notes"
                  rows={2}
                  maxLength={600}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingRequest(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Sandbox Coordination Fee Payment Modal */}
      {paymentModalReq && (
        <SandboxPaymentModal
          request={paymentModalReq}
          onClose={() => setPaymentModalReq(null)}
          onPaymentUpdated={(updatedReq, msg) => {
            setRequests((prev) =>
              prev.map((item) => (item.requestId === updatedReq.requestId ? updatedReq : item)),
            );
            setPaymentModalReq(null);
            setStatusMessage(msg);
          }}
        />
      )}
    </WorkspaceLayout>
  );
}
