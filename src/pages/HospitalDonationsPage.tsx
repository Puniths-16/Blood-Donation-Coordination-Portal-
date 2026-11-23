import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Droplets,
  PlusCircle,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import { BLOOD_COMPONENTS, formatDate } from '../lib/clinicalRules.ts';
import type { BloodComponent, DonationHistoryItem } from '../types/user.ts';

interface HospitalDonationsPageProps {
  onNavigate: (path: string) => void;
}

interface EnrolledDonorOption {
  donorId: string;
  fullName: string;
  email: string;
  bloodGroup: string;
  location: string;
}

interface FacilityRequestOption {
  requestId: string;
  patientReference: string;
  bloodGroup: string;
  bloodComponent: string;
  requestStatus: string;
}

interface HospitalDonationsResponse {
  donations: DonationHistoryItem[];
  enrolledDonors: EnrolledDonorOption[];
  facilityRequests: FacilityRequestOption[];
}

export function HospitalDonationsPage({ onNavigate }: HospitalDonationsPageProps) {
  const [donations, setDonations] = useState<DonationHistoryItem[]>([]);
  const [enrolledDonors, setEnrolledDonors] = useState<EnrolledDonorOption[]>([]);
  const [facilityRequests, setFacilityRequests] = useState<FacilityRequestOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Record Donation Modal state
  const [showLogModal, setShowLogModal] = useState(false);
  const [selectedDonorId, setSelectedDonorId] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [bloodComponent, setBloodComponent] = useState<BloodComponent>('Whole Blood');
  const [unitsDonated, setUnitsDonated] = useState('1');
  const [donationDate, setDonationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<HospitalDonationsResponse>('/api/hospital/donations');
      setDonations(data.donations);
      setEnrolledDonors(data.enrolledDonors);
      setFacilityRequests(data.facilityRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hospital donation records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLogDonation = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setModalError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; donation: DonationHistoryItem }>(
        '/api/hospital/donations',
        {
          method: 'POST',
          body: {
            donorId: selectedDonorId,
            requestId: selectedRequestId || null,
            bloodComponent,
            unitsDonated: Number(unitsDonated),
            donationDate,
            remarks: remarks.trim(),
          },
        },
      );
      setDonations((prev) => [data.donation, ...prev]);
      setShowLogModal(false);
      setSelectedDonorId('');
      setSelectedRequestId('');
      setUnitsDonated('1');
      setRemarks('');
      setStatusMessage(data.message);
    } catch (err) {
      if (err instanceof ApiError) setModalError(err.message);
      else setModalError('Unable to record verified donation.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalUnits = donations.reduce((sum, item) => sum + item.unitsDonated, 0);

  return (
    <WorkspaceLayout
      currentPath="/hospital/donations"
      pageTitle="Donation Records"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span>Facility Donation History</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#991B1B]">
                {donations.length} Verified Record{donations.length === 1 ? '' : 's'}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-700">
                {totalUnits} Unit{totalUnits === 1 ? '' : 's'} Total
              </span>
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              Verified Blood Donations at Your Hospital
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Log voluntary blood donations verified by your blood bank staff. Recording a donation
              updates the donor&apos;s official history and last donation date automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setDonationDate(new Date().toISOString().slice(0, 10));
              setShowLogModal(true);
            }}
            className="btn-crimson-3d inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Record Verified Donation</span>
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
            onClick={loadData}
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

      {/* Records Table / List */}
      <section className="mt-6">
        {loading ? (
          <div className="surface-3d h-44 animate-pulse rounded-2xl p-6" />
        ) : donations.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <Droplets className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-semibold text-slate-950">
              No verified donations recorded at this facility yet
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              Donations are recorded automatically when you complete an assigned blood request with
              an accepted donor, or manually using the Record Verified Donation button above.
            </p>
          </div>
        ) : (
          <div className="surface-3d overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3.5">Record ID</th>
                    <th className="px-5 py-3.5">Voluntary Donor</th>
                    <th className="px-5 py-3.5">Blood &amp; Units</th>
                    <th className="px-5 py-3.5">Linked Request</th>
                    <th className="px-5 py-3.5">Donation Date</th>
                    <th className="px-5 py-3.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {donations.map((item) => (
                    <tr key={item.historyId} className="hover:bg-slate-50/60">
                      <td className="px-5 py-4 align-top">
                        <p className="font-mono font-semibold text-slate-900">{item.historyId}</p>
                        <p className="mt-0.5 font-semibold text-emerald-700">
                          {item.donationStatus}
                        </p>
                      </td>
                      <td className="px-5 py-4 align-top">
                        <p className="flex items-center gap-1 font-semibold text-slate-900">
                          <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>{item.donorName || item.donorId}</span>
                        </p>
                        <p className="mt-0.5 text-slate-500">{item.donorEmail}</p>
                      </td>
                      <td className="px-5 py-4 align-top">
                        <p className="font-semibold text-slate-950">
                          <span className="font-mono text-[#991B1B]">{item.bloodGroup}</span> ·{' '}
                          {item.bloodComponent}
                        </p>
                        <p className="mt-0.5 font-mono tabular-nums text-slate-600">
                          {item.unitsDonated} {item.unitsDonated === 1 ? 'unit' : 'units'}
                        </p>
                      </td>
                      <td className="px-5 py-4 align-top">
                        {item.requestId ? (
                          <>
                            <p className="font-mono font-semibold text-slate-800">
                              {item.requestId}
                            </p>
                            {item.patientReference && (
                              <p className="mt-0.5 text-slate-500">{item.patientReference}</p>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">Direct facility donation</span>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top">
                        <p className="flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900">
                          <CalendarCheck2
                            className="h-3.5 w-3.5 text-emerald-700"
                            aria-hidden="true"
                          />
                          <span>{formatDate(item.donationDate)}</span>
                        </p>
                      </td>
                      <td className="max-w-xs px-5 py-4 align-top text-slate-600">
                        {item.remarks || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Log Verified Donation Modal */}
      {showLogModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Verified Donation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Record Verified Blood Donation
                </h3>
                <p className="text-xs text-slate-500">
                  Updates the donor&apos;s Donation History and Last Donation Date immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {modalError}
              </p>
            )}

            <form onSubmit={handleLogDonation} className="mt-4 space-y-4">
              <div>
                <label htmlFor="don-donor" className="block text-xs font-semibold text-slate-700">
                  Enrolled Voluntary Donor <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  id="don-donor"
                  required
                  value={selectedDonorId}
                  onChange={(e) => setSelectedDonorId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                >
                  <option value="">Select an enrolled donor...</option>
                  {enrolledDonors.map((d) => (
                    <option key={d.donorId} value={d.donorId}>
                      {d.fullName} ({d.bloodGroup}) — {d.location} [{d.donorId}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="don-req" className="block text-xs font-semibold text-slate-700">
                  Linked Facility Blood Request (Optional)
                </label>
                <select
                  id="don-req"
                  value={selectedRequestId}
                  onChange={(e) => setSelectedRequestId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                >
                  <option value="">None (Direct voluntary donation)</option>
                  {facilityRequests.map((r) => (
                    <option key={r.requestId} value={r.requestId}>
                      {r.requestId} — {r.bloodGroup} {r.bloodComponent} ({r.patientReference})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="don-comp" className="block text-xs font-semibold text-slate-700">
                    Blood Component
                  </label>
                  <select
                    id="don-comp"
                    value={bloodComponent}
                    onChange={(e) => setBloodComponent(e.target.value as BloodComponent)}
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
                  <label htmlFor="don-units" className="block text-xs font-semibold text-slate-700">
                    Units (1–10)
                  </label>
                  <input
                    id="don-units"
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={unitsDonated}
                    onChange={(e) => setUnitsDonated(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="don-date" className="block text-xs font-semibold text-slate-700">
                  Donation Date <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="don-date"
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={donationDate}
                  onChange={(e) => setDonationDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="don-remarks" className="block text-xs font-semibold text-slate-700">
                  Blood Bank Desk Remarks (Optional)
                </label>
                <textarea
                  id="don-remarks"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Completed standard hospital screening and donation collection."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="btn-secondary-3d rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || enrolledDonors.length === 0}
                  className="btn-crimson-3d rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {submitting ? 'Recording...' : 'Save Verified Donation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
