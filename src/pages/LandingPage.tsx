import { ArrowRight, Building2, Check, ShieldCheck, UserCheck } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { ThreeHematologyScene } from '../components/ThreeHematologyScene.tsx';
import { TiltSurface } from '../components/TiltSurface.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const COORDINATION_IMAGE = '/src/assets/images/clinical_coordination_3d_1795107051529.jpg';

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Unified Single Account',
    description:
      'Every individual registers once with a common account. Request blood immediately when needed, or optionally enable a donor profile later from the same dashboard.',
  },
  {
    number: '02.',
    title: 'Hospital Verification Gate',
    description:
      'Blood requests are assigned to registered, administrator-approved hospitals that review request authenticity and donor blood reports before matching begins.',
  },
  {
    number: '03.',
    title: 'Structured Priority & Matching',
    description:
      'Requests receive automatic day-based administrative priority, while compatible, available donors with fresh approved reports are ranked and notified in-app.',
  },
];

const ROLE_CARDS = [
  {
    icon: UserCheck,
    title: 'Requesters & Voluntary Donors',
    meta: 'Unified Account · Common User Dashboard',
    description:
      'One login serves both roles. Anyone can submit and track a blood requirement without becoming a donor, while enrolled donors can still submit requests normally.',
    points: [
      'Create and track blood requests with live status history',
      'Optional Become a Donor enrollment on the same account',
      'Blood test date-based report freshness tracking and availability control',
    ],
  },
  {
    icon: Building2,
    title: 'Verified Hospitals',
    meta: 'Admin-Approved Access · Assigned Requests Only',
    description:
      'Hospitals register separately with official documentation and review only blood requests assigned to their facility once verified by the administrator.',
    points: [
      'One-step verification or rejection of assigned blood requests',
      'Secure review of uploaded donor blood reports',
      'Flag rare or limited-availability coordination needs',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Portal Administrators',
    meta: 'Protected Governance · Live Database Oversight',
    description:
      'Dedicated administrative oversight ensures hospital registrations are checked manually, records stay accurate, and portal metrics reflect genuine data.',
    points: [
      'Review and approve or reject hospital registration applications',
      'Monitor users, donors, requests, and report verification states',
      'Audit coordination fee records and live operational summaries',
    ],
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { user } = useAuth();
  const primaryTarget = user ? '/dashboard' : '/register';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <PublicHeader currentPath="/" onNavigate={onNavigate} />

      <main>
        {/* Hero Section: Balanced 2-column split with interactive 3D sculpture */}
        <section className="mx-auto max-w-[1280px] px-6 pb-20 pt-12 lg:pb-24 lg:pt-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-[#991B1B]">
                Healthcare Coordination · Structured Blood Request Workflow
              </p>

              <h1
                className="mt-4 max-w-xl font-display font-bold tracking-tight text-slate-950"
                style={{
                  fontSize: 'clamp(2.35rem, 4.1vw, 3.65rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                Coordinated blood requests, verified by hospitals.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Blood Donation Coordination Portal connects patients, voluntary donors, verified
                hospitals, and administrators inside one disciplined platform—bringing hospital
                verification, automatic priority calculation, and donor coordination together.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(primaryTarget)}
                  className="btn-crimson-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-6 py-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] focus-visible:ring-offset-2"
                >
                  <span>{user ? 'Go to Dashboard' : 'Create User Account'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate(user ? '/dashboard' : '/login')}
                  className="btn-secondary-3d inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-6 py-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2"
                >
                  <span>{user ? 'Manage Profile' : 'Sign In to Portal'}</span>
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/register-hospital')}
                    className="whitespace-nowrap px-2 py-2 text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#991B1B] hover:decoration-[#991B1B]"
                  >
                    Register Hospital
                  </button>
                )}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-6 text-xs text-slate-500">
                <span>Single account for requesting &amp; donating</span>
                <span aria-hidden="true">·</span>
                <span>Hospital-verified requests</span>
                <span aria-hidden="true">·</span>
                <span>Medical screening remains with qualified hospital staff</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ThreeHematologyScene />
            </div>
          </div>
        </section>

        {/* How It Works: Asymmetric Bento featuring studio 3D architectural render */}
        <section
          id="how-it-works"
          className="border-t border-slate-200 bg-white py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#991B1B]">Coordination Architecture</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                One connected workflow from request submission to completion.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Instead of scattering donor searches and unverified emergency messages across
                disconnected channels, every request follows an auditable hospital-verified sequence.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Wide editorial 3D visual container */}
              <div className="surface-3d overflow-hidden rounded-2xl lg:col-span-7">
                <div className="relative h-full min-h-[300px] bg-gradient-to-br from-[#F8FAFC] to-white">
                  <img
                    src={COORDINATION_IMAGE}
                    alt="3D studio rendering of three connected clinical modules linked by deep crimson glass conduits representing requester, hospital verification, and donor coordination"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Numbered 3D-tilt workflow pillars */}
              <div className="flex flex-col justify-between gap-5 lg:col-span-5">
                {WORKFLOW_STEPS.map((step) => (
                  <TiltSurface key={step.number} maxTilt={3} className="rounded-2xl p-6">
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#991B1B]">
                        {step.number}
                      </span>
                      <h3 className="font-display text-lg font-semibold text-slate-950">
                        {step.title}
                      </h3>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {step.description}
                    </p>
                  </TiltSurface>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Three-Dashboard Role Model */}
        <section className="border-t border-slate-200 bg-[#F8FAFC] py-20 lg:py-24">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-[#991B1B]">Three Focused Workspaces</p>
                <h2
                  className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  Built for requesters, voluntary donors, hospitals, and administrators.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/about')}
                className="btn-secondary-3d self-start whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold md:self-auto"
              >
                Read Portal Guidelines
              </button>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <TiltSurface
                    key={card.title}
                    maxTilt={3.5}
                    className="flex flex-col justify-between rounded-2xl p-7"
                  >
                    <div>
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#991B1B]/15 bg-[#FEF2F2] text-[#991B1B]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="mt-5 font-display text-xl font-semibold text-slate-950">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-slate-500">{card.meta}</p>
                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        {card.description}
                      </p>
                    </div>

                    <ul className="mt-6 space-y-2.5 border-t border-slate-200/80 pt-5 text-sm text-slate-700">
                      {card.points.map((point) => (
                        <li key={point} className="flex items-start gap-2.5">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]"
                            aria-hidden="true"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </TiltSurface>
                );
              })}
            </div>
          </div>
        </section>

        {/* Clinical Integrity & Entry Action Band */}
        <section className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="surface-3d rounded-3xl px-8 py-12 sm:px-12 lg:flex lg:items-center lg:justify-between lg:gap-12">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-[#991B1B]">Clinical Responsibility Notice</p>
                <h2
                  className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  Digital coordination with strict medical boundaries.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  This platform organizes blood requests, hospital verification, document freshness
                  reminders, and voluntary donor responses. Qualified hospital and blood-bank
                  personnel remain solely responsible for clinical screening, compatibility
                  confirmation, and blood collection.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3 lg:mt-0 lg:shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate(primaryTarget)}
                  className="btn-crimson-3d whitespace-nowrap rounded-xl px-6 py-3.5 text-sm font-semibold"
                >
                  {user ? 'Open My Dashboard' : 'Register Your Account'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="btn-secondary-3d whitespace-nowrap rounded-xl px-6 py-3.5 text-sm font-semibold"
                >
                  About the Portal
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row sm:items-center">
          <div>
            <p className="font-display font-semibold text-slate-900">
              Blood Donation Coordination Portal
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Healthcare &amp; Blood Donation Coordination · Incremental Development Model
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#991B1B]">
              Overview
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/about')}
              className="hover:text-[#991B1B]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onNavigate(user ? '/dashboard' : '/login')}
              className="hover:text-[#991B1B]"
            >
              {user ? 'Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate(user ? '/profile' : '/register')}
              className="hover:text-[#991B1B]"
            >
              {user ? 'Profile Settings' : 'Create Account'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
