import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/clinicalRules.ts';
import type { BloodRequest, PaymentRecord, PaymentStatus } from '../types/user.ts';

interface SandboxPaymentModalProps {
  request: BloodRequest;
  onClose: () => void;
  onPaymentUpdated: (updatedRequest: BloodRequest, message: string) => void;
}

const PAYMENT_METHODS = ['Sandbox UPI', 'Sandbox Card', 'Sandbox NetBanking'] as const;

export function SandboxPaymentModal({
  request,
  onClose,
  onPaymentUpdated,
}: SandboxPaymentModalProps) {
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHODS)[number]>('Sandbox UPI');
  const [simulatedOutcome, setSimulatedOutcome] = useState<PaymentStatus>('Successful');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);
  const [updatedReq, setUpdatedReq] = useState<BloodRequest | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiRequest<{
        message: string;
        payment: PaymentRecord;
        request: BloodRequest;
      }>('/api/payments/sandbox', {
        method: 'POST',
        body: {
          requestId: request.requestId,
          paymentMethod,
          simulatedOutcome,
        },
      });
      setReceipt(data.payment);
      setUpdatedReq(data.request);
      setServerMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Unable to complete sandbox payment simulation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinish = () => {
    if (updatedReq && serverMessage) {
      onPaymentUpdated(updatedReq, serverMessage);
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sandbox Coordination Fee Checkout"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold text-[#991B1B]">
              Sandbox Payment Gateway · Rare / Limited-Availability Request
            </p>
            <h3 className="mt-0.5 font-display text-xl font-bold text-slate-950">
              Administrative Coordination Fee
            </h3>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
              {request.requestId} · {request.bloodGroup} {request.bloodComponent} ·{' '}
              {request.hospitalName}
            </p>
          </div>
          <button
            type="button"
            onClick={receipt ? handleFinish : onClose}
            aria-label="Close payment modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ethical Safeguard Notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs leading-relaxed text-slate-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-slate-950">Ethical Policy:</strong> This is a
            simulated sandbox administrative coordination/service fee for rare or limited-availability
            blood logistics. Voluntary donors are never paid for blood, and standard blood requests
            remain strictly free (₹0).
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {receipt ? (
          <div className="mt-5 space-y-5">
            <div
              className={`rounded-xl border p-5 ${
                receipt.paymentStatus === 'Successful'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : receipt.paymentStatus === 'Pending'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-red-200 bg-red-50/70'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {receipt.paymentStatus === 'Successful' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                ) : receipt.paymentStatus === 'Pending' ? (
                  <Clock className="h-5 w-5 text-amber-700" aria-hidden="true" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-700" aria-hidden="true" />
                )}
                <div>
                  <p className="font-display text-base font-bold text-slate-950">
                    Sandbox Payment {receipt.paymentStatus}
                  </p>
                  <p className="text-xs text-slate-600">{serverMessage}</p>
                </div>
              </div>

              <dl className="mt-4 divide-y divide-slate-200/70 text-xs">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Transaction ID</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-950">
                    {receipt.transactionId}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Payment ID</dt>
                  <dd className="font-mono tabular-nums text-slate-800">{receipt.paymentId}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Coordination Fee</dt>
                  <dd className="font-mono font-bold tabular-nums text-slate-950">
                    ₹{receipt.amount.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Payment Method</dt>
                  <dd className="font-medium text-slate-900">{receipt.paymentMethod}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Timestamp</dt>
                  <dd className="font-mono tabular-nums text-slate-800">
                    {formatDate(receipt.paymentDate)}
                  </dd>
                </div>
                {receipt.failureReason && (
                  <div className="py-2">
                    <dt className="text-slate-500">Gateway Note</dt>
                    <dd className="mt-0.5 text-red-800">{receipt.failureReason}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              {receipt.paymentStatus === 'Failed' && (
                <button
                  type="button"
                  onClick={() => {
                    setReceipt(null);
                    setError(null);
                  }}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Retry Simulation
                </button>
              )}
              <button
                type="button"
                onClick={handleFinish}
                className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold"
              >
                Done &amp; Return to Requests
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {/* Fee Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Rare / Limited-Availability Reason
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {request.rareReason || 'Rare blood group / limited regional donor availability'}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-medium text-slate-500">Sandbox Fee</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-[#991B1B]">
                    ₹{request.coordinationFeeAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <p className="text-xs font-semibold text-slate-700">Select Sandbox Payment Method</p>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {PAYMENT_METHODS.map((method) => {
                  const selected = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{method}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sandbox Outcome Simulator */}
            <div>
              <p className="text-xs font-semibold text-slate-700">
                Sandbox Test Outcome (Simulated Gateway Response)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Choose the simulated outcome to verify Successful, Pending, or Failed transaction
                handling with real server-generated transaction IDs.
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      value: 'Successful',
                      title: 'Successful',
                      desc: 'Immediate receipt & confirmation',
                      tone: 'border-emerald-600 bg-emerald-50 text-emerald-900',
                    },
                    {
                      value: 'Pending',
                      title: 'Pending',
                      desc: 'Awaiting settlement (can resolve)',
                      tone: 'border-amber-600 bg-amber-50 text-amber-900',
                    },
                    {
                      value: 'Failed',
                      title: 'Failed',
                      desc: 'Simulated bank decline (can retry)',
                      tone: 'border-red-600 bg-red-50 text-red-900',
                    },
                  ] as const
                ).map((opt) => {
                  const active = simulatedOutcome === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSimulatedOutcome(opt.value)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? opt.tone
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.title}</p>
                      <p className="mt-0.5 text-[11px] opacity-80">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {submitting
                  ? 'Processing Sandbox Transaction...'
                  : `Submit ₹${request.coordinationFeeAmount.toLocaleString('en-IN')} (${simulatedOutcome})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
