import { useState } from 'react';
import { ArrowRight, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  darkMode: boolean;
  onToggleTheme: () => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/relay_vault_architecture_1796694488894.jpg';

export function SignInView({
  onSignIn,
  signingIn,
  authError,
  darkMode,
  onToggleTheme,
}: SignInViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            RelayVault
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#workflow"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#security"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Wallet safety
            </a>
            <a
              href="#transparency"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Simulation model
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-4">
                  Bandwidth yield treasury &amp; payout router
                </p>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.1] [text-wrap:balance] mb-6">
                  Capture unclaimed bandwidth credits and route every payout automatically.
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl mb-8">
                  Consolidate idle-bandwidth node pools, DePIN epoch rewards, and ISP uptime SLA
                  rebates in one private workspace. Set sweep thresholds, fee ceilings, and split
                  allocations across public digital wallet addresses.
                </p>

                <div className="flex flex-wrap items-center gap-4 mb-4">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                  >
                    <span>{signingIn ? 'Connecting Google account…' : 'Continue with Google'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {authError && (
                  <p
                    role="alert"
                    className="mt-3 text-sm text-rose-600 dark:text-rose-400 max-w-md"
                  >
                    {authError}
                  </p>
                )}

                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
                  Public receive addresses only · Private keys and seed phrases are blocked by
                  validation · Synced privately to your Firebase account
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative w-full h-full min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                {!imgFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Brushed titanium hardware vault module next to optical glass prisms refracting cool emerald light on slate stone"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 text-slate-200">
                    <ShieldCheck className="w-12 h-12 text-teal-400 mb-3" aria-hidden="true" />
                    <p className="font-display text-lg font-semibold">RelayVault Architecture</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Automated bandwidth credit routing workspace
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column unboxed capability strip below hero split */}
          <div
            id="workflow"
            className="mt-16 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
          >
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">01. Track sources</p>
              <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Unified reward pools
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Monitor DePIN relay nodes, residential pools, and ISP SLA rebates alongside live
                browser link speed snapshots.
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">02. Guardrails</p>
              <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Thresholds &amp; fee caps
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Trigger sweeps once aggregate unclaimed credits pass your minimum dollar floor and
                stay under your max fee ceiling.
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">03. Split routing</p>
              <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Multi-vault allocation
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Distribute every net payout by percentage across Base, Solana, Polygon, Ethereum,
                Lightning, or ACH references.
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">04. Audit trail</p>
              <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Immutable sweep ledger
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every settled receipt is locked against edits in Firestore and exportable to CSV or
                JSON for accounting.
              </p>
            </div>
          </div>
        </section>

        {/* Security & Transparency Row */}
        <section
          id="security"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
        >
          <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="flex items-start gap-4">
              <Lock className="w-5 h-5 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Non-custodial by design
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  RelayVault never asks for wallet private keys, WIF strings, or 12/24-word
                  recovery phrases. Input guards and database rules actively reject whitespace and
                  64-character hex secret formats.
                </p>
              </div>
            </div>

            <div id="transparency" className="flex items-start gap-4">
              <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                  Transparent simulation &amp; tracking notice
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Web browsers cannot extract real money directly from raw network traffic or
                  execute live on-chain transfers independently. All capture sweeps and wallet
                  allocations are tracked as clearly labeled simulated ledger entries
                  (<span className="font-mono text-xs">SIM-RV-*</span>).
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>RelayVault · Private bandwidth yield &amp; routing workspace</span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light theme' : 'Dark theme'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
