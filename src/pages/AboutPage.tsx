import { ArrowLeft, ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

const EMBLEM_IMAGE = '/src/assets/images/blood_care_emblem_3d_1795107081526.jpg';

const PRINCIPLES = [
  {
    title: 'Single Account, Optional Donor Path',
    body: 'Users never have to maintain separate accounts to request blood and donate blood. Every registered account can request blood immediately and optionally activate a donor profile from the same dashboard.',
  },
  {
    title: 'Hospital Verification Before Matching',
    body: 'Hospitals register separately and are verified once by the portal administrator. Approved hospitals review individual blood requests assigned to their facility before donor matching begins.',
  },
  {
    title: 'Automatic Day-Based Request Priority',
    body: 'Requests are automatically categorized as Normal (>7 days), Moderate (4–7 days), Urgent (2–3 days), or Critical (0–1 day) from the required date as an administrative coordination indicator.',
  },
  {
    title: 'Blood Test Date-Based Freshness Rules',
    body: 'Donor report freshness is measured from the actual blood test date: 0–14 days recent, 15–20 days renewal reminder, and 21+ days outdated under project-defined administrative document rules.',
  },
];

export function AboutPage({ onNavigate }: AboutPageProps) {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <PublicHeader currentPath="/about" onNavigate={onNavigate} />

      <main className="mx-auto max-w-[1200px] px-6 py-12 lg:py-16">
        <button
          type="button"
          onClick={() => onNavigate(user ? '/dashboard' : '/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#991B1B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{user ? 'Back to Dashboard' : 'Back to Overview'}</span>
        </button>

        <section className="mt-8 grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-sm font-medium text-[#991B1B]">About the Portal</p>
            <h1
              className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl"
              style={{ textWrap: 'balance', lineHeight: 1.1 }}
            >
              Structured digital coordination for blood requests and voluntary donors.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-600">
              During urgent healthcare situations, coordinating between patients, hospitals, and
              compatible voluntary donors often breaks down into unverified phone calls and manual
              searches. The Blood Donation Coordination Portal brings all parties into one verified,
              transparent workflow developed step-by-step using the Incremental Software Development
              Model.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate(user ? '/dashboard' : '/register')}
                className="btn-crimson-3d inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
              >
                <span>{user ? 'Open Dashboard' : 'Create User Account'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="btn-secondary-3d rounded-xl px-6 py-3 text-sm font-semibold"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="surface-3d h-full overflow-hidden rounded-2xl">
              <img
                src={EMBLEM_IMAGE}
                alt="Minimalist 3D crimson glass blood drop suspended inside brushed platinum and porcelain coordination rings"
                referrerPolicy="no-referrer"
                className="h-full min-h-[300px] w-full object-cover"
              />
            </div>
          </div>
        </section>

        <section className="mt-16">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Core Coordination Principles
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {PRINCIPLES.map((item) => (
              <TiltSurface key={item.title} maxTilt={3} className="rounded-2xl p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#991B1B]"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
                  </div>
                </div>
              </TiltSurface>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <div className="surface-3d rounded-2xl p-7 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#991B1B]">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-950">
                  Medical &amp; Ethical Safeguards
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  This portal is strictly a digital coordination platform. It does not perform
                  automated medical diagnoses, does not interpret laboratory values, and does not
                  declare donors medically eligible to donate. All clinical screening, compatibility
                  verification, and blood collection procedures are conducted exclusively by
                  qualified hospital and blood-bank personnel. Blood is never bought or sold on this
                  platform, and no payments are made to individual donors.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
