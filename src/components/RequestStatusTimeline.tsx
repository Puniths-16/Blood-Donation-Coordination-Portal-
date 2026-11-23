import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../lib/clinicalRules.ts';
import type { RequestPriority, RequestStatusHistoryEntry } from '../types/user.ts';

interface RequestStatusTimelineProps {
  currentStatus: string;
  requestPriority?: RequestPriority;
  statusHistory?: RequestStatusHistoryEntry[];
  compact?: boolean;
}

const CORE_STAGES = [
  { key: 'Created', label: 'Created' },
  { key: 'Hospital Verification', label: 'Hospital Verification' },
  { key: 'Verified', label: 'Verified' },
  { key: 'Matching', label: 'Donor Matching' },
  { key: 'Donor Accepted', label: 'Donor Accepted' },
  { key: 'Completed', label: 'Completed' },
] as const;

function resolveReachedStageIndex(
  currentStatus: string,
  history?: RequestStatusHistoryEntry[],
): number {
  const indexMap: Record<string, number> = {
    Created: 0,
    'Pending Hospital Onboarding': 0,
    'Hospital Verification': 1,
    Verified: 2,
    Matching: 3,
    'No Matching Donors': 3,
    'Donor Accepted': 4,
    Completed: 5,
  };

  if (currentStatus in indexMap) {
    return indexMap[currentStatus];
  }

  // For Cancelled or Rejected, determine the furthest normal stage reached from audit history
  if (history && history.length > 0) {
    let maxIdx = 0;
    for (const entry of history) {
      if (entry.newStatus in indexMap) {
        maxIdx = Math.max(maxIdx, indexMap[entry.newStatus]);
      }
      if (entry.previousStatus && entry.previousStatus in indexMap) {
        maxIdx = Math.max(maxIdx, indexMap[entry.previousStatus]);
      }
    }
    return maxIdx;
  }

  return 1;
}

export function RequestStatusTimeline({
  currentStatus,
  requestPriority,
  statusHistory,
  compact = false,
}: RequestStatusTimelineProps) {
  const [auditOpen, setAuditOpen] = useState(false);

  const reachedIndex = resolveReachedStageIndex(currentStatus, statusHistory);
  const isTerminalNegative = currentStatus === 'Rejected' || currentStatus === 'Cancelled';
  const isBranchNotice =
    currentStatus === 'No Matching Donors' || currentStatus === 'Pending Hospital Onboarding';
  const isPastDueOpen =
    requestPriority === 'Past Due' && !['Completed', 'Cancelled', 'Rejected'].includes(currentStatus);

  return (
    <div className={compact ? 'mt-3 border-t border-slate-100 pt-3' : 'mt-4 border-t border-slate-100 pt-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">Coordination Progress Timeline</p>
        <p className="text-xs text-slate-500">
          Current Stage:{' '}
          <span
            className={`font-semibold ${
              currentStatus === 'Completed' || currentStatus === 'Donor Accepted' || currentStatus === 'Verified'
                ? 'text-emerald-700'
                : currentStatus === 'Rejected' || currentStatus === 'Cancelled'
                  ? 'text-red-700'
                  : 'text-amber-700'
            }`}
          >
            {currentStatus}
          </span>
        </p>
      </div>

      {/* Horizontal Stepper */}
      <ol
        aria-label="Blood request lifecycle stages"
        className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        {CORE_STAGES.map((stage, idx) => {
          const isCompletedStage = !isTerminalNegative && idx < reachedIndex;
          const isCurrentStage =
            !isTerminalNegative &&
            idx === reachedIndex &&
            currentStatus !== 'No Matching Donors' &&
            currentStatus !== 'Pending Hospital Onboarding';
          const isDoneFinal = currentStatus === 'Completed' && idx <= 5;
          const isHistoricalBeforeStop = isTerminalNegative && idx <= reachedIndex;

          const nodeClasses =
            isDoneFinal || isCompletedStage
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : isCurrentStage
                ? 'border-[#991B1B] bg-[#991B1B] text-white'
                : isHistoricalBeforeStop
                  ? 'border-slate-400 bg-slate-400 text-white'
                  : 'border-slate-200 bg-white text-slate-400';

          const labelClasses =
            isDoneFinal || isCompletedStage
              ? 'text-slate-900 font-semibold'
              : isCurrentStage
                ? 'text-[#991B1B] font-semibold'
                : isHistoricalBeforeStop
                  ? 'text-slate-600 font-medium'
                  : 'text-slate-400';

          return (
            <li
              key={stage.key}
              className="flex items-center gap-2 rounded-lg bg-[#F8FAFC] px-2.5 py-2"
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-mono font-bold ${nodeClasses}`}
                aria-hidden="true"
              >
                {isDoneFinal || isCompletedStage ? (
                  <Check className="h-3 w-3" />
                ) : (
                  idx + 1
                )}
              </span>
              <span className={`truncate text-[11px] leading-tight ${labelClasses}`}>
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Branch / Terminal Notices */}
      {isTerminalNegative && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>
            This request reached <strong>{currentStatus}</strong> status and is no longer in active
            donor coordination.
          </span>
        </div>
      )}

      {isBranchNotice && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            {currentStatus === 'No Matching Donors'
              ? 'No eligible donors currently satisfied blood compatibility, availability, and 14-day approved report criteria. The hospital can re-run matching once eligible donors become available.'
              : 'Unlisted hospital submitted — awaiting administrator onboarding review before hospital verification and donor matching can begin.'}
          </span>
        </div>
      )}

      {isPastDueOpen && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <Clock className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>
            Administrative notice: the required date for this open request is now{' '}
            <strong>Past Due</strong>. Please coordinate directly with the assigned hospital or
            update/cancel the request.
          </span>
        </div>
      )}

      {/* Expandable Chronological Status Audit Trail */}
      {statusHistory && statusHistory.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setAuditOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#991B1B]"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Timestamped Audit Trail ({statusHistory.length})</span>
            {auditOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {auditOpen && (
            <ol className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 text-xs">
              {statusHistory.map((h) => (
                <li
                  key={h.historyId}
                  className="flex flex-col justify-between gap-1 rounded-lg bg-[#F8FAFC] px-3 py-2 sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{h.newStatus}</span>
                    {h.previousStatus && (
                      <span className="text-slate-400"> (from {h.previousStatus})</span>
                    )}
                    {h.remarks && <p className="mt-0.5 text-slate-600">{h.remarks}</p>}
                  </div>
                  <div className="shrink-0 text-left font-mono text-[11px] tabular-nums text-slate-500 sm:text-right">
                    <p>{formatDateTime(h.timestamp)}</p>
                    <p className="font-sans text-slate-400">
                      by {h.updatedByName} ({h.updatedByRole})
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
