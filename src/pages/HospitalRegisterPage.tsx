import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Droplets,
  Eye,
  EyeOff,
  FileUp,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError } from '../lib/api.ts';
import { formatFileSize } from '../lib/clinicalRules.ts';

interface HospitalRegisterPageProps {
  onNavigate: (path: string) => void;
}

const AUTH_VISUAL = '/src/assets/images/blood_care_emblem_3d_1795107081526.jpg';
const ACCEPTED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function HospitalRegisterPage({ onNavigate }: HospitalRegisterPageProps) {
  const { registerHospital } = useAuth();

  const [hospitalName, setHospitalName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [regCertFile, setRegCertFile] = useState<File | null>(null);
  const [supportFile, setSupportFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleFileSelect = (
    event: ChangeEvent<HTMLInputElement>,
    kind: 'registrationCertificate' | 'supportingDocument',
  ) => {
    const file = event.target.files?.[0] ?? null;
    clearFieldError(kind);
    if (!file) {
      if (kind === 'registrationCertificate') setRegCertFile(null);
      else setSupportFile(null);
      return;
    }

    if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
      if (kind === 'registrationCertificate') setRegCertFile(null);
      else setSupportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: 'Only PDF, JPEG, or PNG documents are accepted.',
      }));
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      if (kind === 'registrationCertificate') setRegCertFile(null);
      else setSupportFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        [kind]: 'Document size must not exceed 5 MB.',
      }));
      return;
    }

    if (kind === 'registrationCertificate') setRegCertFile(file);
    else setSupportFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    if (hospitalName.trim().length < 3) {
      errors.hospitalName = 'Hospital name must be at least 3 characters.';
    }
    if (registrationNumber.trim().length < 3) {
      errors.registrationNumber = 'Official hospital registration number is required.';
    }
    if (representativeName.trim().length < 2) {
      errors.representativeName = 'Authorized representative name is required.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      errors.email = 'Enter a valid official hospital email address.';
    }
    if (!phone.trim()) {
      errors.phone = 'Enter a valid hospital phone number.';
    }
    if (city.trim().length < 2) {
      errors.city = 'Enter the city where the hospital operates.';
    }
    if (location.trim().length < 2) {
      errors.location = 'Enter the hospital locality or area.';
    }
    if (address.trim().length < 6) {
      errors.address = 'Enter the complete hospital street address.';
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Password must be at least 8 characters with at least one letter and number.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (!regCertFile) {
      errors.registrationCertificate =
        'Hospital Registration Certificate (PDF, JPEG, or PNG) is compulsory.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please review the highlighted hospital registration fields.');
      return;
    }

    const formData = new FormData();
    formData.append('hospitalName', hospitalName.trim());
    formData.append('registrationNumber', registrationNumber.trim());
    formData.append('representativeName', representativeName.trim());
    formData.append('email', email.trim());
    formData.append('phone', phone.trim());
    formData.append('city', city.trim());
    formData.append('location', location.trim());
    formData.append('address', address.trim());
    formData.append('password', password);
    formData.append('confirmPassword', confirmPassword);
    formData.append('registrationCertificate', regCertFile!);
    if (supportFile) {
      formData.append('supportingDocument', supportFile);
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await registerHospital(formData);
      onNavigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Unable to submit hospital registration. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left 3D Clinical Showcase */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-slate-200 bg-white p-10 lg:col-span-4 lg:flex xl:p-12">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-b from-[#B91C1C] to-[#7F1D1D] text-white shadow-[0_4px_12px_-2px_rgba(153,27,27,0.38)]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-950">
              Blood Donation Portal
            </span>
          </button>

          <p className="mt-10 text-xs font-semibold text-[#991B1B]">
            Verified Facility Onboarding
          </p>
          <h1
            className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Register your hospital or blood bank.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Hospital accounts are verified manually by the portal administrator before receiving
            assigned blood requests or reviewing donor blood reports.
          </p>
        </div>

        <div className="surface-3d my-8 overflow-hidden rounded-2xl">
          <img
            src={AUTH_VISUAL}
            alt="3D clinical crimson glass emblem representing hospital verification"
            referrerPolicy="no-referrer"
            className="h-56 w-full object-cover"
          />
        </div>

        <div className="flex items-start gap-3 text-xs text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" aria-hidden="true" />
          <p>
            Registration certificates are stored privately outside public directories and reviewed
            strictly by the portal administrator.
          </p>
        </div>
      </aside>

      {/* Right Hospital Registration Form */}
      <main className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-8 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#991B1B]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Overview</span>
            </button>
            <div className="flex items-center gap-4 text-sm">
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="font-medium text-slate-600 hover:text-slate-950"
              >
                Standard User Signup
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-semibold text-[#991B1B] hover:text-[#7F1D1D]"
              >
                Sign In
              </button>
            </div>
          </div>

          <div className="surface-3d rounded-2xl p-7 sm:p-9">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#991B1B]">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
                  Hospital Registration
                </h2>
                <p className="text-xs text-slate-500">
                  Separate institutional onboarding · Subject to Admin approval
                </p>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hosp-name" className="block text-xs font-semibold text-slate-700">
                    Hospital / Blood Bank Name <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-name"
                    type="text"
                    value={hospitalName}
                    onChange={(e) => {
                      setHospitalName(e.target.value);
                      clearFieldError('hospitalName');
                    }}
                    placeholder="e.g. Manipal Hospital Old Airport Rd"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.hospitalName && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.hospitalName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="hosp-reg-no"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Official Registration / License Number{' '}
                    <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-reg-no"
                    type="text"
                    value={registrationNumber}
                    onChange={(e) => {
                      setRegistrationNumber(e.target.value);
                      clearFieldError('registrationNumber');
                    }}
                    placeholder="e.g. KA-BLR-HOSP-2026-8841"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.registrationNumber && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.registrationNumber}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hosp-rep" className="block text-xs font-semibold text-slate-700">
                    Authorized Representative Name <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-rep"
                    type="text"
                    value={representativeName}
                    onChange={(e) => {
                      setRepresentativeName(e.target.value);
                      clearFieldError('representativeName');
                    }}
                    placeholder="e.g. Dr. Meera Nair (Blood Bank Officer)"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.representativeName && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.representativeName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="hosp-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Official Phone Number <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearFieldError('phone');
                    }}
                    placeholder="+91 80 2502 4444"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hosp-city" className="block text-xs font-semibold text-slate-700">
                    City <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-city"
                    type="text"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      clearFieldError('city');
                    }}
                    placeholder="e.g. Bengaluru"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.city && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.city}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="hosp-loc" className="block text-xs font-semibold text-slate-700">
                    Area / Locality <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="hosp-loc"
                    type="text"
                    value={location}
                    onChange={(e) => {
                      setLocation(e.target.value);
                      clearFieldError('location');
                    }}
                    placeholder="e.g. HAL Old Airport Road"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                  />
                  {fieldErrors.location && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.location}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="hosp-addr" className="block text-xs font-semibold text-slate-700">
                  Full Hospital Street Address <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="hosp-addr"
                  type="text"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    clearFieldError('address');
                  }}
                  placeholder="Building, street, pin code"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
                )}
              </div>

              {/* Login Credentials */}
              <div className="border-t border-slate-200 pt-5">
                <p className="text-xs font-semibold text-slate-900">Hospital Login Credentials</p>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="hosp-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Official Hospital Email <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      id="hosp-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                      placeholder="bloodbank@hospital.org"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div className="sm:col-span-1">
                    <label
                      htmlFor="hosp-pass"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password <span className="text-[#991B1B]">*</span>
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="hosp-pass"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError('password');
                        }}
                        placeholder="Min 8 chars"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-9 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="hosp-cpass"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirm Password <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      id="hosp-cpass"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearFieldError('confirmPassword');
                      }}
                      placeholder="Re-enter password"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#991B1B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20"
                    />
                    {fieldErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Document Uploads */}
              <div className="border-t border-slate-200 pt-5">
                <p className="text-xs font-semibold text-slate-900">
                  Verification Documents (PDF, JPEG, PNG · Max 5 MB each)
                </p>

                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hosp-cert-file"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Hospital Registration Certificate <span className="text-[#991B1B]">*</span>
                    </label>
                    <label
                      htmlFor="hosp-cert-file"
                      className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-3 py-5 text-center transition-colors hover:border-[#991B1B]/60 hover:bg-red-50/30"
                    >
                      <FileUp className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
                      <span className="mt-1.5 max-w-full truncate text-xs font-semibold text-slate-900">
                        {regCertFile ? regCertFile.name : 'Upload Registration Certificate'}
                      </span>
                      <span className="mt-0.5 text-xs text-slate-500">
                        {regCertFile ? formatFileSize(regCertFile.size) : 'Compulsory · PDF/JPG/PNG'}
                      </span>
                      <input
                        id="hosp-cert-file"
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        onChange={(e) => handleFileSelect(e, 'registrationCertificate')}
                        className="sr-only"
                      />
                    </label>
                    {fieldErrors.registrationCertificate && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.registrationCertificate}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="hosp-support-file"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Supporting Blood Bank License{' '}
                      <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <label
                      htmlFor="hosp-support-file"
                      className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-3 py-5 text-center transition-colors hover:border-slate-400"
                    >
                      <FileUp className="h-5 w-5 text-slate-500" aria-hidden="true" />
                      <span className="mt-1.5 max-w-full truncate text-xs font-semibold text-slate-900">
                        {supportFile ? supportFile.name : 'Upload Supporting Document'}
                      </span>
                      <span className="mt-0.5 text-xs text-slate-500">
                        {supportFile ? formatFileSize(supportFile.size) : 'Optional · PDF/JPG/PNG'}
                      </span>
                      <input
                        id="hosp-support-file"
                        type="file"
                        accept=".pdf,image/jpeg,image/png"
                        onChange={(e) => handleFileSelect(e, 'supportingDocument')}
                        className="sr-only"
                      />
                    </label>
                    {fieldErrors.supportingDocument && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.supportingDocument}</p>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-crimson-3d mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>
                  {submitting
                    ? 'Submitting Hospital Application...'
                    : 'Submit Hospital Registration for Approval'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
