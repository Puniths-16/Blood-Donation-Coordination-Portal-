import {
  AlertCircle,
  Building2,
  CalendarClock,
  Info,
  PlusCircle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiRequest } from '../lib/api.ts';
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  getPriorityTextClass,
  previewRequestPriority,
} from '../lib/clinicalRules.ts';
import type {
  BloodComponent,
  BloodGroup,
  BloodRequest,
  VerifiedHospitalOption,
} from '../types/user.ts';

interface BloodRequestFormPageProps {
  onNavigate: (path: string) => void;
}

export function BloodRequestFormPage({ onNavigate }: BloodRequestFormPageProps) {
  const { user, isDonor } = useAuth();

  const [verifiedHospitals, setVerifiedHospitals] = useState<VerifiedHospitalOption[]>([]);
  const [hospitalSearch, setHospitalSearch] = useState('');
  const [useUnlistedHospital, setUseUnlistedHospital] = useState(true);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');

  const [patientReference, setPatientReference] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('');
  const [bloodComponent, setBloodComponent] = useState<BloodComponent>('Whole Blood');
  const [unitsRequired, setUnitsRequired] = useState('1');
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalLocation, setHospitalLocation] = useState('');
  const [hospitalContact, setHospitalContact] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [location, setLocation] = useState(user?.location ?? '');
  const [contactNumber, setContactNumber] = useState(user?.phone ?? '');
  const [additionalInfo, setAdditionalInfo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void apiRequest<{ hospitals: VerifiedHospitalOption[] }>('/api/requests/hospitals-options')
      .then((res) => {
        if (!active) return;
        setVerifiedHospitals(res.hospitals);
        if (res.hospitals.length > 0) {
          setUseUnlistedHospital(false);
        } else {
          setUseUnlistedHospital(true);
        }
      })
      .catch(() => {
        if (active) setUseUnlistedHospital(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredHospitals = useMemo(() => {
    const q = hospitalSearch.trim().toLowerCase();
    if (!q) return verifiedHospitals;
    return verifiedHospitals.filter(
      (h) =>
        h.hospitalName.toLowerCase().includes(q) ||
        h.location.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q),
    );
  }, [verifiedHospitals, hospitalSearch]);

  const priorityPreview = useMemo(() => {
    if (!requiredDate) return null;
    return previewRequestPriority(requiredDate);
  }, [requiredDate]);

  if (!user) return null;

  const clearFieldError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSelectVerifiedHospital = (hospital: VerifiedHospitalOption) => {
    setSelectedHospitalId(hospital.hospitalId);
    setHospitalName(hospital.hospitalName);
    setHospitalLocation(hospital.location);
    setUseUnlistedHospital(false);
    clearFieldError('hospitalName');
    clearFieldError('hospitalLocation');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (patientReference.trim().length < 2) {
      nextErrors.patientReference = 'Enter patient name or hospital reference ID.';
    }
    if (!bloodGroup) nextErrors.bloodGroup = 'Select the required blood group.';
    const parsedUnits = Number(unitsRequired);
    if (!Number.isInteger(parsedUnits) || parsedUnits < 1 || parsedUnits > 10) {
      nextErrors.unitsRequired = 'Units required must be between 1 and 10.';
    }
    if (hospitalName.trim().length < 2) {
      nextErrors.hospitalName = 'Hospital name is compulsory.';
    }
    if (hospitalLocation.trim().length < 2) {
      nextErrors.hospitalLocation = 'Enter the hospital city or area.';
    }
    if (!requiredDate) {
      nextErrors.requiredDate = 'Select the required date.';
    }
    if (location.trim().length < 2) {
      nextErrors.location = 'Enter the coordination location / city.';
    }
    if (!contactNumber.trim()) {
      nextErrors.contactNumber = 'Enter a valid requester contact number.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('Please review the highlighted blood request fields.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest<{ message: string; request: BloodRequest }>('/api/requests', {
        method: 'POST',
        body: {
          patientReference: patientReference.trim(),
          bloodGroup,
          bloodComponent,
          unitsRequired: parsedUnits,
          hospitalId: useUnlistedHospital ? null : selectedHospitalId || null,
          hospitalName: hospitalName.trim(),
          hospitalLocation: hospitalLocation.trim(),
          isUnlistedHospital: useUnlistedHospital,
          hospitalContact: hospitalContact.trim(),
          requiredDate: requiredDate.trim(),
          location: location.trim(),
          contactNumber: contactNumber.trim(),
          additionalInfo: additionalInfo.trim(),
        },
      });
      onNavigate('/requests');
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Unable to submit blood request. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceLayout
      currentPath="/requests/new"
      pageTitle="Request Blood"
      onNavigate={onNavigate}
    >
      <div className="mx-auto max-w-4xl">
        <section className="surface-3d rounded-2xl p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#991B1B]">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">
                <span>
                  {isDonor
                    ? 'Submitting via Unified Account (Voluntary Donor & Requester)'
                    : 'Submitting via Standard User Account'}
                </span>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>Compulsory Hospital Linkage</span>
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
                Create a Blood Request
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Every blood request must be linked to a hospital for verification and coordination.
                Administrative priority is computed automatically by the portal based on the
                required date.
              </p>
            </div>
          </div>
        </section>

        {formError && (
          <div
            role="alert"
            className="mt-6 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="surface-3d mt-6 rounded-2xl p-6 sm:p-8" noValidate>
          {/* Section 1: Patient & Blood Requirements */}
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950">
              1. Blood &amp; Component Requirement
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Specify exact blood group, required blood component, and unit count
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="req-patient"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Patient Name / Hospital Reference ID <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-patient"
                  type="text"
                  value={patientReference}
                  onChange={(e) => {
                    setPatientReference(e.target.value);
                    clearFieldError('patientReference');
                  }}
                  placeholder="e.g. Patient Name or IPD Case Ref #4421"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.patientReference && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.patientReference}</p>
                )}
              </div>

              <div>
                <label htmlFor="req-bg" className="block text-xs font-semibold text-slate-700">
                  Required Blood Group <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  id="req-bg"
                  value={bloodGroup}
                  onChange={(e) => {
                    setBloodGroup(e.target.value as BloodGroup);
                    clearFieldError('bloodGroup');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                >
                  <option value="">Select blood group</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
                {fieldErrors.bloodGroup && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.bloodGroup}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="req-component"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Blood Component <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  id="req-component"
                  value={bloodComponent}
                  onChange={(e) => {
                    setBloodComponent(e.target.value as BloodComponent);
                    clearFieldError('bloodComponent');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                >
                  {BLOOD_COMPONENTS.map((comp) => (
                    <option key={comp} value={comp}>
                      {comp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="req-units" className="block text-xs font-semibold text-slate-700">
                  Units Required (1–10) <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-units"
                  type="number"
                  min={1}
                  max={10}
                  value={unitsRequired}
                  onChange={(e) => {
                    setUnitsRequired(e.target.value);
                    clearFieldError('unitsRequired');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.unitsRequired && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.unitsRequired}</p>
                )}
              </div>

              <div>
                <label htmlFor="req-date" className="block text-xs font-semibold text-slate-700">
                  Required Date <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-date"
                  type="date"
                  value={requiredDate}
                  onChange={(e) => {
                    setRequiredDate(e.target.value);
                    clearFieldError('requiredDate');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.requiredDate && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.requiredDate}</p>
                )}
              </div>
            </div>

            {/* Automatic Read-Only Administrative Priority Indicator */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3.5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <CalendarClock className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
                  <span>System-Calculated Administrative Request Priority</span>
                </div>
                {priorityPreview ? (
                  <p className="text-sm font-bold">
                    <span className={getPriorityTextClass(priorityPreview.requestPriority)}>
                      {priorityPreview.requestPriority}
                    </span>{' '}
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                      (
                      {priorityPreview.daysRemaining < 0
                        ? `${Math.abs(priorityPreview.daysRemaining)}d past date`
                        : priorityPreview.daysRemaining === 0
                          ? 'Required today'
                          : `${priorityPreview.daysRemaining} ${
                              priorityPreview.daysRemaining === 1 ? 'day' : 'days'
                            } remaining`}
                      )
                    </span>
                  </p>
                ) : (
                  <span className="text-xs text-slate-500">Select a required date to preview</span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Administrative coordination indicator computed automatically on the server (&gt;7d
                Normal, 4–7d Moderate, 2–3d Urgent, 0–1d Critical, &lt;0d Past Due). Priority is
                never manually selected and does not represent medical triage.
              </p>
            </div>
          </div>

          {/* Section 2: Compulsory Hospital Selection */}
          <div className="mt-8 border-t border-slate-200 pt-7">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-950">
                  2. Compulsory Hospital Selection
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select a verified hospital or submit an unlisted hospital for administrator review
                </p>
              </div>
              {verifiedHospitals.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextUnlisted = !useUnlistedHospital;
                    setUseUnlistedHospital(nextUnlisted);
                    if (nextUnlisted) {
                      setSelectedHospitalId('');
                      setHospitalName('');
                      setHospitalLocation('');
                    }
                  }}
                  className="text-xs font-semibold text-[#991B1B] hover:underline"
                >
                  {useUnlistedHospital
                    ? 'Choose from Verified Hospitals'
                    : 'Hospital not listed? Submit details'}
                </button>
              )}
            </div>

            {verifiedHospitals.length > 0 && !useUnlistedHospital ? (
              <div className="mt-4 space-y-3">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={hospitalSearch}
                    onChange={(e) => setHospitalSearch(e.target.value)}
                    placeholder="Search verified hospitals by name or city..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                </div>
                <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                  {filteredHospitals.map((hospital) => {
                    const selected = selectedHospitalId === hospital.hospitalId;
                    return (
                      <button
                        key={hospital.hospitalId}
                        type="button"
                        onClick={() => handleSelectVerifiedHospital(hospital)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-[#991B1B] bg-[#FEF2F2]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-950">
                          {hospital.hospitalName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">{hospital.location}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]"
                    aria-hidden="true"
                  />
                  <p>
                    {verifiedHospitals.length === 0
                      ? 'No verified hospitals are onboarded yet in this increment. Enter the treating hospital details below to log your request and submit the hospital for administrator review. Unlisted hospitals remain in "Pending Hospital Onboarding" status and will not trigger donor matching until verified.'
                      : 'Submitting an unlisted hospital records your blood request as "Pending Hospital Onboarding" and flags the hospital details for administrator review. Donor matching cannot start until the hospital is verified.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="req-hosp-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Hospital Name <span className="text-[#991B1B]">*</span>
                    </label>
                    <div className="relative mt-1.5">
                      <Building2
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="req-hosp-name"
                        type="text"
                        value={hospitalName}
                        onChange={(e) => {
                          setHospitalName(e.target.value);
                          clearFieldError('hospitalName');
                        }}
                        placeholder="e.g. St. John's Medical Centre"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                      />
                    </div>
                    {fieldErrors.hospitalName && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.hospitalName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="req-hosp-loc"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Hospital Location / Area <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      id="req-hosp-loc"
                      type="text"
                      value={hospitalLocation}
                      onChange={(e) => {
                        setHospitalLocation(e.target.value);
                        clearFieldError('hospitalLocation');
                      }}
                      placeholder="e.g. Koramangala, Bengaluru"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                    />
                    {fieldErrors.hospitalLocation && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.hospitalLocation}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="req-hosp-contact"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Hospital Desk / Blood Bank Phone{' '}
                      <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      id="req-hosp-contact"
                      type="tel"
                      value={hospitalContact}
                      onChange={(e) => {
                        setHospitalContact(e.target.value);
                        clearFieldError('hospitalContact');
                      }}
                      placeholder="+91 80 2206 5000"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                    />
                    {fieldErrors.hospitalContact && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.hospitalContact}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Coordination Contact Details */}
          <div className="mt-8 border-t border-slate-200 pt-7">
            <h3 className="font-display text-base font-semibold text-slate-950">
              3. Coordination Location &amp; Contact
            </h3>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-location"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Coordination City / Area <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-location"
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    clearFieldError('location');
                  }}
                  placeholder="e.g. Bengaluru"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.location && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.location}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="req-contact"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Requester Contact Number <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-contact"
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => {
                    setContactNumber(e.target.value);
                    clearFieldError('contactNumber');
                  }}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.contactNumber && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.contactNumber}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="req-notes" className="block text-xs font-semibold text-slate-700">
                  Additional Information{' '}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <textarea
                  id="req-notes"
                  rows={3}
                  maxLength={600}
                  value={additionalInfo}
                  onChange={(e) => {
                    setAdditionalInfo(e.target.value);
                    clearFieldError('additionalInfo');
                  }}
                  placeholder="Ward / blood bank counter timings or coordinator notes (do not include sensitive private medical records)."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
              </div>
            </div>

            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                Standard blood donation coordination is completely free and voluntary; donors are
                never paid for donating blood.
              </span>
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-6">
            <button
              type="button"
              onClick={() => onNavigate('/requests')}
              className="btn-secondary-3d rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Submitting Request...' : 'Submit Blood Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </WorkspaceLayout>
  );
}
