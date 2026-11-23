import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  HeartHandshake,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { RequestStatusTimeline } from '../components/RequestStatusTimeline.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatDate, formatDateTime, getPriorityTextClass } from '../lib/clinicalRules.ts';
import type { DonorInvitationItem } from '../types/user.ts';

interface DonorInvitationsPageProps {
  onNavigate: (path: string) => void;
}

type InviteFilter = 'all' | 'Notified' | 'Accepted' | 'Declined';

export function DonorInvitationsPage({ onNavigate }: DonorInvitationsPageProps) {
  const [isDonor, setIsDonor] = useState(true);
  const [invitations, setInvitations] = useState<DonorInvitationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<InviteFilter>('all');

  // Response modal state (Accept or Decline with optional note)
  const [modalItem, setModalItem] = useState<DonorInvitationItem | null>(null);
  const [modalDecision, setModalDecision] = useState<'Accepted' | 'Declined'>('Accepted');
  const [responseNote, setResponseNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        isDonor: boolean;
        invitations: DonorInvitationItem[];
      }>('/api/donor/invitations');
      setIsDonor(data.isDonor);
      setInvitations(data.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load matching blood requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  const filteredInvitations = useMemo(() => {
    if (filter === 'all') return invitations;
    return invitations.filter((inv) => inv.responseStatus === filter);
  }, [invitations, filter]);

  const pendingCount = invitations.filter(
    (inv) =>
      inv.responseStatus === 'Notified' &&
      !['Completed', 'Cancelled', 'Rejected'].includes(inv.request.requestStatus),
  ).length;
  const acceptedCount = invitations.filter((inv) => inv.responseStatus === 'Accepted').length;
  const declinedCount = invitations.filter((inv) => inv.responseStatus === 'Declined').length;

  const openRespondModal = (item: DonorInvitationItem, decision: 'Accepted' | 'Declined') => {
    setModalItem(item);
    setModalDecision(decision);
    setResponseNote('');
    setModalError(null);
  };

  const handleSubmitResponse = async (event: FormEvent) => {
    event.preventDefault();
    if (!modalItem) return;

    setSubmitting(true);
    setModalError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{
        message: string;
        invitation: DonorInvitationItem;
      }>(`/api/donor/invitations/${modalItem.responseId}/respond`, {
        method: 'PATCH',
        body: {
          decision: modalDecision,
          note: responseNote.trim(),
        },
      });
      setInvitations((prev) =>
        prev.map((inv) => (inv.responseId === modalItem.responseId ? data.invitation : inv)),
      );
      setModalItem(null);
      setResponseNote('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setModalError(err.message);
      } else {
        setModalError('Unable to submit your response. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceLayout
      currentPath="/donor/invitations"
      pageTitle="Matching Requests"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span>Voluntary Donor Coordination</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#991B1B]">
                {pendingCount} Awaiting Response
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-emerald-700">
                {acceptedCount} Accepted
              </span>
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              Incoming Matching Blood Requests
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Verified hospitals notify you here when your blood group, availability, location, and
              approved blood report match a verified blood requirement. All donations are strictly
              voluntary and medically screened at the hospital blood bank.
            </p>
          </div>

          <button
            type="button"
            onClick={loadInvitations}
            className="btn-secondary-3d inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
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
            onClick={loadInvitations}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            Retry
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

      {!loading && !isDonor ? (
        <section className="surface-3d mt-6 rounded-2xl px-6 py-12 text-center">
          <HeartHandshake className="mx-auto h-8 w-8 text-[#991B1B]" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-bold text-slate-950">
            Enroll as a Voluntary Donor to Receive Matching Requests
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Once your donor profile is active and your blood report (tested within 14 days) is
            approved by a verified hospital, compatible requests will appear here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/donor/register')}
            className="btn-crimson-3d mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>Become a Donor</span>
          </button>
        </section>
      ) : (
        <>
          {/* Filter Tabs */}
          <section className="mt-6">
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
              {(
                [
                  { id: 'all', label: `All (${invitations.length})` },
                  { id: 'Notified', label: `Awaiting Response (${pendingCount})` },
                  { id: 'Accepted', label: `Accepted (${acceptedCount})` },
                  { id: 'Declined', label: `Declined (${declinedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    filter === tab.id
                      ? 'bg-[#FEF2F2] text-[#991B1B]'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </section>

          {/* Invitations List */}
          <section className="mt-6 space-y-5">
            {loading ? (
              Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="surface-3d h-44 animate-pulse rounded-2xl p-6" />
              ))
            ) : filteredInvitations.length === 0 ? (
              <div className="surface-3d rounded-2xl px-6 py-12 text-center">
                <p className="font-display text-lg font-semibold text-slate-950">
                  No matching blood requests in this view
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  Keep your donor availability set to <strong>Available</strong> and ensure your
                  latest hospital-approved blood report is within 14 days of its test date to
                  appear in hospital matching runs.
                </p>
              </div>
            ) : (
              filteredInvitations.map((inv) => {
                const req = inv.request;
                const isClosed = ['Completed', 'Cancelled', 'Rejected'].includes(req.requestStatus);
                const canRespond = !isClosed && inv.responseStatus === 'Notified';

                return (
                  <article key={inv.responseId} className="surface-3d rounded-2xl p-6">
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
                      <div>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                          <span className="font-mono font-semibold text-slate-800">
                            {req.requestId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-bold ${getPriorityTextClass(req.requestPriority)}`}>
                            {req.requestPriority} Priority
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold tabular-nums text-[#991B1B]">
                            Match Score {inv.matchingScore}/100
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              inv.responseStatus === 'Accepted'
                                ? 'text-emerald-700'
                                : inv.responseStatus === 'Declined'
                                  ? 'text-slate-500'
                                  : 'text-amber-700'
                            }`}
                          >
                            Your Response: {inv.responseStatus}
                          </span>
                        </p>

                        <h3 className="mt-1.5 flex flex-wrap items-center gap-x-2.5 font-display text-lg font-bold text-slate-950">
                          <span className="font-mono text-[#991B1B]">{req.bloodGroup}</span>
                          <span>{req.bloodComponent}</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-slate-600">
                            ({req.unitsRequired} {req.unitsRequired === 1 ? 'unit' : 'units'})
                          </span>
                        </h3>
                      </div>

                      {canRespond && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openRespondModal(inv, 'Accepted')}
                            className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Accept Request</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRespondModal(inv, 'Declined')}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Decline</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Details Grid */}
                    <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <p className="font-medium text-slate-400">Verified Hospital</p>
                        <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                          <Building2
                            className="h-3.5 w-3.5 shrink-0 text-[#991B1B]"
                            aria-hidden="true"
                          />
                          <span>{req.hospitalName}</span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {inv.hospitalAddress || req.hospitalLocation}
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-slate-400">Required Date</p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900">
                          <CalendarClock
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>{formatDate(req.requiredDate)}</span>
                        </p>
                        <p className="mt-0.5 font-mono tabular-nums text-slate-500">
                          {req.daysRemaining < 0
                            ? `${Math.abs(req.daysRemaining)}d past date`
                            : req.daysRemaining === 0
                              ? 'Required today'
                              : `${req.daysRemaining}d remaining`}
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-slate-400">Hospital Contact &amp; Area</p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono tabular-nums text-slate-900">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{inv.hospitalPhone || req.contactNumber}</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-slate-500">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>{req.location}</span>
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-slate-400">Notified On</p>
                        <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                          {formatDateTime(inv.notifiedAt)}
                        </p>
                        {inv.responseDate && (
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                            Responded {formatDateTime(inv.responseDate)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Transparent Score Breakdown */}
                    {inv.matchingReasons.length > 0 && (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs">
                        <p className="font-semibold text-slate-800">
                          Why You Were Matched ({inv.matchingScore}/100 Coordination Score)
                        </p>
                        <ul className="mt-1.5 space-y-1 text-slate-600">
                          {inv.matchingReasons.map((reason, idx) => (
                            <li key={idx}>· {reason}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {inv.responseNote && (
                      <p className="mt-3 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Your Response Note: </span>
                        {inv.responseNote}
                      </p>
                    )}

                    <RequestStatusTimeline
                      currentStatus={req.requestStatus}
                      requestPriority={req.requestPriority}
                      statusHistory={req.statusHistory}
                      compact
                    />
                  </article>
                );
              })
            )}
          </section>
        </>
      )}

      {/* Accept / Decline Modal */}
      {modalItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            modalDecision === 'Accepted'
              ? 'Accept Matching Blood Request'
              : 'Decline Matching Blood Request'
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  {modalDecision === 'Accepted'
                    ? 'Confirm Voluntary Acceptance'
                    : 'Decline Matching Request'}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {modalItem.request.requestId} · {modalItem.request.bloodGroup}{' '}
                  {modalItem.request.bloodComponent} · {modalItem.request.hospitalName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalItem(null)}
                aria-label="Close response dialog"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalDecision === 'Accepted' && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <p>
                  By accepting, you indicate your voluntary willingness to coordinate with{' '}
                  <strong>{modalItem.request.hospitalName}</strong>. Final clinical screening and
                  donation eligibility are determined solely by qualified hospital blood bank staff.
                </p>
              </div>
            )}

            {modalError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                {modalError}
              </p>
            )}

            <form onSubmit={handleSubmitResponse} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="donor-response-note"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Optional Coordination Note for Hospital
                </label>
                <textarea
                  id="donor-response-note"
                  rows={3}
                  maxLength={400}
                  value={responseNote}
                  onChange={(e) => setResponseNote(e.target.value)}
                  placeholder={
                    modalDecision === 'Accepted'
                      ? 'e.g. Available to visit the hospital blood bank tomorrow morning after 9:30 AM.'
                      : 'e.g. Currently traveling out of town this week.'
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalItem(null)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60 ${
                    modalDecision === 'Accepted'
                      ? 'btn-crimson-3d'
                      : 'bg-slate-800 text-white hover:bg-slate-900'
                  }`}
                >
                  {submitting
                    ? 'Submitting...'
                    : modalDecision === 'Accepted'
                      ? 'Confirm Acceptance'
                      : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
