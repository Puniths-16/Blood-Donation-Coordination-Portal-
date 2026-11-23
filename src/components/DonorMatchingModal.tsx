import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatDate, formatDateTime } from '../lib/clinicalRules.ts';
import type { DonorMatchingResponse, ExtendedBloodRequest } from '../types/user.ts';

interface DonorMatchingModalProps {
  request: ExtendedBloodRequest;
  onClose: () => void;
  onNotified: (updatedRequest: ExtendedBloodRequest, message: string) => void;
}

export function DonorMatchingModal({
  request,
  onClose,
  onNotified,
}: DonorMatchingModalProps) {
  const [data, setData] = useState<DonorMatchingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dispatching, setDispatching] = useState(false);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DonorMatchingResponse>(
        `/api/hospital/requests/${request.requestId}/matches`,
      );
      setData(res);
      // Pre-select all eligible donors who haven't been notified yet
      const unnotified = res.matchedDonors
        .filter((d) => d.existingResponseStatus === null)
        .map((d) => d.donorId);
      setSelectedIds(unnotified);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run donor matching engine.');
    } finally {
      setLoading(false);
    }
  }, [request.requestId]);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const toggleDonor = (donorId: string) => {
    setSelectedIds((prev) =>
      prev.includes(donorId) ? prev.filter((id) => id !== donorId) : [...prev, donorId],
    );
  };

  const handleDispatchNotifications = async () => {
    if (!data) return;
    setDispatching(true);
    setError(null);
    try {
      const res = await apiRequest<{
        message: string;
        notifiedCount: number;
        request: ExtendedBloodRequest;
      }>(`/api/hospital/requests/${request.requestId}/notify-donors`, {
        method: 'POST',
        body: {
          donorIds: data.matchedDonors.length > 0 ? selectedIds : [],
        },
      });
      onNotified(res.request, res.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to dispatch notifications to matched donors.');
      }
    } finally {
      setDispatching(false);
    }
  };

  const unnotifiedDonors =
    data?.matchedDonors.filter((d) => d.existingResponseStatus === null) ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Donor Matching Engine"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">
              {request.requestId} · {request.bloodGroup} {request.bloodComponent} ·{' '}
              {request.unitsRequired} {request.unitsRequired === 1 ? 'unit' : 'units'}
            </p>
            <h3 className="mt-0.5 font-display text-lg font-bold text-slate-950">
              Rule-Based Donor Matching &amp; Ranking
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Mandatory filters: Component compatibility · Available · Active profile ·
              Hospital-approved blood report tested within 14 days
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donor matching dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#991B1B]" aria-hidden="true" />
              <p className="mt-2.5 text-xs font-medium">
                Evaluating compatible donors, blood report freshness, and location scores...
              </p>
            </div>
          ) : data ? (
            <>
              {/* Compatibility & Exclusion Transparency Strip */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">
                      Compatible Donor Blood Groups ({request.bloodComponent})
                    </p>
                    <p className="mt-1 font-mono font-semibold text-[#991B1B]">
                      {data.compatibleBloodGroups.join(' · ')}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-base font-bold tabular-nums text-slate-950">
                      {data.matchedDonors.length} Eligible Match
                      {data.matchedDonors.length === 1 ? '' : 'es'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Out of{' '}
                      <span className="font-mono tabular-nums">
                        {data.exclusionSummary.totalCompatibleDonors}
                      </span>{' '}
                      compatible registered donor(s)
                    </p>
                  </div>
                </div>

                {data.exclusionSummary.totalCompatibleDonors > data.matchedDonors.length && (
                  <p className="mt-3 border-t border-slate-200 pt-2.5 text-[11px] text-slate-600">
                    Filtered out by mandatory gates:{' '}
                    <span className="font-mono tabular-nums">
                      {data.exclusionSummary.excludedUnavailableOrInactive}
                    </span>{' '}
                    unavailable/inactive ·{' '}
                    <span className="font-mono tabular-nums">
                      {data.exclusionSummary.excludedUnapprovedReport}
                    </span>{' '}
                    report pending/rejected ·{' '}
                    <span className="font-mono tabular-nums">
                      {data.exclusionSummary.excludedReportOlderThan14Days}
                    </span>{' '}
                    report older than 14 days
                    {data.exclusionSummary.excludedSelfRequester > 0
                      ? ` · ${data.exclusionSummary.excludedSelfRequester} self-requester`
                      : ''}
                  </p>
                )}
              </div>

              {/* Clinical Boundary Note */}
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]"
                  aria-hidden="true"
                />
                <p>
                  Ranking scores reflect administrative coordination factors (Location up to 40 pts +
                  Availability 30 pts + Active Verified Profile 30 pts). Each donor&apos;s{' '}
                  <strong>Last Donation Date</strong> is shown below for hospital clinical staff
                  review prior to collection.
                </p>
              </div>

              {/* Ranked Eligible Donors */}
              {data.matchedDonors.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-10 text-center">
                  <Users className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 font-display text-base font-semibold text-slate-900">
                    No Eligible Donors Currently Match All Mandatory Criteria
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                    Ensure compatible donors have an active profile, are marked{' '}
                    <strong>Available</strong>, and hold a hospital-approved blood report tested
                    within the last 14 days. You may record &ldquo;No Matching Donors&rdquo; on this
                    request now and re-run matching once eligible donors are approved.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <p className="font-semibold text-slate-800">
                      Ranked Eligible Donors ({data.matchedDonors.length})
                    </p>
                    {unnotifiedDonors.length > 0 && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedIds(unnotifiedDonors.map((d) => d.donorId))}
                          className="font-semibold text-[#991B1B] hover:underline"
                        >
                          Select All New ({unnotifiedDonors.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedIds([])}
                          className="font-medium text-slate-500 hover:text-slate-800"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {data.matchedDonors.map((donor, idx) => {
                    const alreadyNotified = donor.existingResponseStatus !== null;
                    const isChecked = selectedIds.includes(donor.donorId);

                    return (
                      <div
                        key={donor.donorId}
                        className={`rounded-xl border p-4 transition-colors ${
                          alreadyNotified
                            ? 'border-slate-200 bg-[#F8FAFC]'
                            : isChecked
                              ? 'border-[#991B1B]/40 bg-[#FEF2F2]/35'
                              : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Select donor ${donor.donorName}`}
                              checked={isChecked}
                              disabled={alreadyNotified}
                              onChange={() => toggleDonor(donor.donorId)}
                              className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#991B1B] disabled:opacity-40"
                            />
                            <div>
                              <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                                <span className="font-mono font-semibold text-slate-800">
                                  #{idx + 1}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-bold text-[#991B1B]">
                                  {donor.bloodGroup}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {donor.isExactBloodGroup
                                    ? 'Exact Group Match'
                                    : 'Component Compatible'}
                                </span>
                                {alreadyNotified && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`font-semibold ${
                                        donor.existingResponseStatus === 'Accepted'
                                          ? 'text-emerald-700'
                                          : donor.existingResponseStatus === 'Declined'
                                            ? 'text-red-700'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      {donor.existingResponseStatus}
                                    </span>
                                  </>
                                )}
                              </p>

                              <h4 className="mt-0.5 font-display text-sm font-bold text-slate-950">
                                {donor.donorName}{' '}
                                <span className="font-mono text-xs font-normal text-slate-500">
                                  ({donor.donorId})
                                </span>
                              </h4>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                  {donor.location} ({donor.locationTier})
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                                  {donor.contactNumber}
                                </span>
                                <span className="font-mono tabular-nums">
                                  Last Donation:{' '}
                                  <strong className="text-slate-900">
                                    {donor.lastDonationDate
                                      ? formatDate(donor.lastDonationDate)
                                      : 'None recorded'}
                                  </strong>
                                </span>
                              </div>

                              <p className="mt-1.5 text-[11px] text-slate-500">
                                Approved Blood Report: tested{' '}
                                <span className="font-mono tabular-nums">
                                  {formatDate(donor.latestReportTestDate)}
                                </span>{' '}
                                ({donor.latestReportAge}d old · {donor.latestReportFreshness})
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-left sm:text-right">
                            <p className="font-mono text-lg font-bold tabular-nums text-[#991B1B]">
                              {donor.matchingScore}
                              <span className="text-xs font-normal text-slate-400">/100</span>
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-slate-500">
                              Loc {donor.locationScore} + Avail {donor.availabilityScore} + Prof{' '}
                              {donor.profileScore}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Existing Responses Log */}
              {data.existingResponses.length > 0 && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <h4 className="font-display text-sm font-semibold text-slate-950">
                    Dispatched Donor Responses ({data.existingResponses.length})
                  </h4>
                  <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {data.existingResponses.map((resp) => (
                      <div
                        key={resp.responseId}
                        className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {resp.donorName}{' '}
                            <span className="font-mono text-[#991B1B]">
                              ({resp.donorBloodGroup})
                            </span>{' '}
                            · <span className="font-mono tabular-nums">{resp.donorContact}</span>
                          </p>
                          <p className="mt-0.5 text-slate-500">
                            Score {resp.matchingScore}/100 · Notified {formatDateTime(resp.notifiedAt)}
                            {resp.donorLastDonationDate
                              ? ` · Last Donation ${formatDate(resp.donorLastDonationDate)}`
                              : ''}
                          </p>
                          {resp.responseNote && (
                            <p className="mt-1 text-slate-700">Note: {resp.responseNote}</p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 font-semibold ${
                            resp.responseStatus === 'Accepted'
                              ? 'text-emerald-700'
                              : resp.responseStatus === 'Declined'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {resp.responseStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] px-6 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            {data && data.matchedDonors.length === 0
              ? 'No eligible donors matched on this run.'
              : unnotifiedDonors.length === 0
                ? 'All currently eligible ranked donors have already been notified.'
                : `${selectedIds.length} donor(s) selected to receive an in-app matching invitation.`}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Close
            </button>
            {data && data.matchedDonors.length === 0 && request.requestStatus !== 'No Matching Donors' && (
              <button
                type="button"
                onClick={handleDispatchNotifications}
                disabled={dispatching}
                className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {dispatching ? 'Recording...' : 'Record No Matching Donors'}
              </button>
            )}
            {data && unnotifiedDonors.length > 0 && (
              <button
                type="button"
                onClick={handleDispatchNotifications}
                disabled={dispatching || selectedIds.length === 0}
                className="btn-crimson-3d inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {dispatching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {dispatching
                    ? 'Notifying Donors...'
                    : `Notify ${selectedIds.length} Selected Donor${selectedIds.length === 1 ? '' : 's'}`}
                </span>
              </button>
            )}
            {data && data.matchedDonors.length > 0 && unnotifiedDonors.length === 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                All Eligible Notified
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
