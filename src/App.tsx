import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowUpRight,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Radio,
  ReceiptText,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LedgerView } from './components/LedgerView';
import { OverviewView } from './components/OverviewView';
import { RoutingView } from './components/RoutingView';
import { SignInView } from './components/SignInView';
import { SourcesView } from './components/SourcesView';
import { SweepConfirmModal } from './components/SweepConfirmModal';
import { WalletsView } from './components/WalletsView';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  createSource,
  createWallet,
  deleteSource,
  deleteWallet,
  ensureUserProfile,
  executeCaptureSweep,
  finalizeQueuedSweep,
  rebalanceWalletAllocations,
  saveRoutingConfig,
  seedSamplePortfolio,
  simulateBandwidthAccrual,
  toggleSourceStatus,
  toggleWalletStatus,
  updateSource,
  updateWallet,
  type SourceInput,
  type WalletInput,
} from './lib/relayService';
import { computeSweepPreview } from './lib/routingEngine';
import {
  DEFAULT_ROUTING_CONFIG,
  formatMoney,
  type BandwidthSource,
  type NavSection,
  type PayoutSweep,
  type RoutingConfig,
  type SourceStatus,
  type UserProfile,
  type WalletStatus,
  type WalletVault,
} from './types/relay';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  pageTitle: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    pageTitle: 'RelayVault Treasury',
    subtitle: 'Monitor unclaimed bandwidth credits and route simulated payouts to your public wallets.',
    icon: LayoutDashboard,
  },
  {
    id: 'sources',
    label: 'Bandwidth Sources',
    pageTitle: 'Bandwidth Sources',
    subtitle: 'Track active relay nodes, DePIN epoch pools, and ISP uptime SLA credit balances.',
    icon: Radio,
  },
  {
    id: 'wallets',
    label: 'Wallet Vaults',
    pageTitle: 'Wallet Vaults',
    subtitle: 'Manage public receive addresses and split weights across your payout destinations.',
    icon: Wallet,
  },
  {
    id: 'routing',
    label: 'Routing Rules',
    pageTitle: 'Routing Rules',
    subtitle: 'Configure minimum sweep thresholds, network fee ceilings, and automatic splits.',
    icon: GitBranch,
  },
  {
    id: 'ledger',
    label: 'Payout Ledger',
    pageTitle: 'Payout Ledger',
    subtitle: 'Review immutable simulated capture receipts, manage queued sweeps, and export records.',
    icon: ReceiptText,
  },
];

interface ToastState {
  message: string;
  tone: 'success' | 'info' | 'error';
}

function getInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem('relayvault_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage error
  }
  return false;
}

function WorkspaceApp() {
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sources, setSources] = useState<BandwidthSource[]>([]);
  const [wallets, setWallets] = useState<WalletVault[]>([]);
  const [sweeps, setSweeps] = useState<PayoutSweep[]>([]);
  const [routingConfig, setRoutingConfig] =
    useState<Omit<RoutingConfig, 'ownerId'>>(DEFAULT_ROUTING_CONFIG);
  const [hasRoutingDoc, setHasRoutingDoc] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sweepTargetSourceId, setSweepTargetSourceId] = useState<string | null | undefined>(
    undefined,
  );
  const [autoOpenAddSource, setAutoOpenAddSource] = useState(false);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('relayvault_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage restriction
    }
  }, [darkMode]);

  // Keep browser tab title synchronized with the active workspace section
  useEffect(() => {
    if (!user) {
      document.title = 'RelayVault — Bandwidth Reward Capture & Wallet Router';
      return;
    }
    const section = NAV_ITEMS.find((n) => n.id === activeNav);
    document.title = section ? `${section.label} · RelayVault` : 'RelayVault';
  }, [user, activeNav]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Auth readiness subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setSources([]);
        setWallets([]);
        setSweeps([]);
        setRoutingConfig(DEFAULT_ROUTING_CONFIG);
        setHasRoutingDoc(false);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Ensure root master user document + attach bounded live Firestore listeners
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    setDataLoading(true);

    const readyFlags = { profile: false, sources: false, wallets: false, routing: false, sweeps: false };
    const markReady = (key: keyof typeof readyFlags) => {
      readyFlags[key] = true;
      if (Object.values(readyFlags).every(Boolean) && !cancelled) {
        setDataLoading(false);
      }
    };

    const unsubs: Array<() => void> = [];

    const boot = async () => {
      try {
        const ensured = await ensureUserProfile(user);
        if (!cancelled) {
          setProfile(ensured);
        }
      } catch (err) {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }

      if (cancelled) return;

      const userPath = `users/${uid}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', uid),
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
            markReady('profile');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, userPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          },
        ),
      );

      const sourcesPath = `users/${uid}/sources`;
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'sources'), where('ownerId', '==', uid), limit(50)),
          (snap) => {
            const list: BandwidthSource[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BandwidthSource, 'id'>),
            }));
            setSources(list);
            markReady('sources');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, sourcesPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          },
        ),
      );

      const walletsPath = `users/${uid}/wallets`;
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'wallets'), where('ownerId', '==', uid), limit(25)),
          (snap) => {
            const list: WalletVault[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WalletVault, 'id'>),
            }));
            setWallets(list);
            markReady('wallets');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, walletsPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          },
        ),
      );

      const routingPath = `users/${uid}/settings/routing`;
      unsubs.push(
        onSnapshot(
          doc(db, 'users', uid, 'settings', 'routing'),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as RoutingConfig;
              setRoutingConfig({
                autoRouteEnabled: data.autoRouteEnabled,
                minThresholdUsd: data.minThresholdUsd,
                cadence: data.cadence,
                maxFeePct: data.maxFeePct,
                estimatedFeePct: data.estimatedFeePct,
                consolidateSmallBalances: data.consolidateSmallBalances,
                slaPriorityWalletId: data.slaPriorityWalletId ?? '',
                currencyDisplay: data.currencyDisplay,
              });
              setHasRoutingDoc(true);
            } else {
              setRoutingConfig(DEFAULT_ROUTING_CONFIG);
              setHasRoutingDoc(false);
            }
            markReady('routing');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, routingPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          },
        ),
      );

      const sweepsPath = `users/${uid}/sweeps`;
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users', uid, 'sweeps'), where('ownerId', '==', uid), limit(50)),
          (snap) => {
            const list: PayoutSweep[] = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PayoutSweep, 'id'>),
              }))
              .sort((a, b) => {
                const ta =
                  a.createdAt && typeof a.createdAt.toMillis === 'function'
                    ? a.createdAt.toMillis()
                    : 0;
                const tb =
                  b.createdAt && typeof b.createdAt.toMillis === 'function'
                    ? b.createdAt.toMillis()
                    : 0;
                return tb - ta;
              });
            setSweeps(list);
            markReady('sweeps');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, sweepsPath);
            } catch (wrapped) {
              setFatalError(wrapped as Error);
            }
          },
        ),
      );
    };

    void boot();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, user]);

  // Throw fatal Firestore errors so ErrorBoundary renders rich context
  if (fatalError) {
    throw fatalError;
  }

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Please allow popups for this page to sign in with Google.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const aggregateSweepPreview = useMemo(
    () => computeSweepPreview(sources, wallets, routingConfig),
    [sources, wallets, routingConfig],
  );

  const modalSweepPreview = useMemo(() => {
    if (sweepTargetSourceId === undefined) return null;
    if (sweepTargetSourceId === null) {
      return computeSweepPreview(sources, wallets, routingConfig, { ignoreThreshold: true });
    }
    return computeSweepPreview(sources, wallets, routingConfig, {
      sourceIds: [sweepTargetSourceId],
      ignoreThreshold: true,
    });
  }, [sweepTargetSourceId, sources, wallets, routingConfig]);

  const activeWalletCount = useMemo(
    () => wallets.filter((w) => w.status === 'active').length,
    [wallets],
  );

  const queuedSweepCount = useMemo(
    () => sweeps.filter((sw) => sw.status === 'queued').length,
    [sweeps],
  );

  const handleSeedSample = async () => {
    if (!uid) return;
    setBusyAction('seed');
    try {
      await seedSamplePortfolio(uid);
      showToast('Sample bandwidth portfolio loaded (10 simulated records).');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateAccrual = async () => {
    if (!uid) return;
    const active = sources.filter((s) => s.status === 'active');
    if (active.length === 0) {
      showToast('Activate at least one bandwidth source to simulate accrual.', 'info');
      return;
    }
    setBusyAction('accrual');
    try {
      const res = await simulateBandwidthAccrual(uid, active);
      showToast(
        `Scanned ${res.updatedCount} active source${res.updatedCount === 1 ? '' : 's'}: +${res.addedGb.toFixed(1)} GB (${formatMoney(res.addedUsd, routingConfig.currencyDisplay)} unclaimed).`,
      );
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSweep = async (status: 'settled' | 'queued', note: string) => {
    if (!uid || !modalSweepPreview) return;
    const isSingle = Boolean(sweepTargetSourceId);
    const triggerType = isSingle
      ? 'single_source'
      : routingConfig.autoRouteEnabled && aggregateSweepPreview.meetsThreshold
        ? 'auto_threshold'
        : 'manual_sweep';

    const result = await executeCaptureSweep(uid, modalSweepPreview, wallets, {
      triggerType,
      status,
      note:
        note ||
        (status === 'queued'
          ? 'Queued pending fee-ceiling or manual review (simulated).'
          : 'Captured and auto-routed across configured public vaults (simulated).'),
    });

    showToast(
      result.status === 'settled'
        ? `Sweep ${result.referenceCode} settled — ${formatMoney(result.netUsd, routingConfig.currencyDisplay)} routed (simulated).`
        : `Sweep ${result.referenceCode} queued for review.`,
    );
  };

  const handleCreateSource = async (input: SourceInput) => {
    if (!uid) return;
    await createSource(uid, input);
    showToast(`Added source "${input.name.trim()}".`);
  };

  const handleUpdateSource = async (id: string, input: SourceInput) => {
    if (!uid) return;
    await updateSource(uid, id, input);
    showToast(`Updated source "${input.name.trim()}".`);
  };

  const handleToggleSourceStatus = async (id: string, nextStatus: SourceStatus) => {
    if (!uid) return;
    await toggleSourceStatus(uid, id, nextStatus);
    showToast(`Source marked ${nextStatus}.`, 'info');
  };

  const handleDeleteSource = async (id: string) => {
    if (!uid) return;
    await deleteSource(uid, id);
    showToast('Bandwidth source deleted.', 'info');
  };

  const handleCreateWallet = async (input: WalletInput) => {
    if (!uid) return;
    await createWallet(uid, input, wallets);
    showToast(`Added wallet vault "${input.label.trim()}".`);
  };

  const handleUpdateWallet = async (id: string, input: WalletInput) => {
    if (!uid) return;
    await updateWallet(uid, id, input, wallets);
    showToast(`Updated wallet vault "${input.label.trim()}".`);
  };

  const handleRebalanceWallets = async (
    updates: Array<{ id: string; allocationPct: number }>,
  ) => {
    if (!uid) return;
    await rebalanceWalletAllocations(uid, updates);
    showToast('Active wallet split weights normalized to 100%.');
  };

  const handleToggleWalletStatus = async (id: string, status: WalletStatus) => {
    if (!uid) return;
    await toggleWalletStatus(uid, id, status);
    showToast(`Wallet vault marked ${status}.`, 'info');
  };

  const handleDeleteWallet = async (id: string) => {
    if (!uid) return;
    await deleteWallet(uid, id);
    showToast('Wallet vault removed.', 'info');
  };

  const handleSaveRouting = async (
    next: Omit<RoutingConfig, 'ownerId' | 'createdAt' | 'updatedAt'>,
    walletSplits: Array<{ id: string; allocationPct: number }>,
  ) => {
    if (!uid) return;
    await saveRoutingConfig(uid, next, hasRoutingDoc);
    if (walletSplits.length > 0) {
      await rebalanceWalletAllocations(uid, walletSplits);
    }
    showToast('Routing rules saved to Firestore.');
  };

  const handleFinalizeQueued = async (
    sweep: PayoutSweep,
    targetStatus: 'settled' | 'cancelled',
  ) => {
    if (!uid) return;
    await finalizeQueuedSweep(uid, sweep, wallets, targetStatus);
    showToast(
      targetStatus === 'settled'
        ? `Sweep ${sweep.referenceCode} settled and vaults credited (simulated).`
        : `Sweep ${sweep.referenceCode} cancelled.`,
      targetStatus === 'settled' ? 'success' : 'info',
    );
  };

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120]">
        <div className="text-sm text-slate-500 dark:text-slate-400">Initializing RelayVault…</div>
      </div>
    );
  }

  // Signed-out gate
  if (!user) {
    return (
      <SignInView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />
    );
  }

  const currentNavItem = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];
  const currentNavLabel = currentNavItem.label;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setActiveNav('overview');
            setMobileNavOpen(false);
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          RelayVault
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Workspace sections" className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'ledger' && queuedSweepCount > 0 && (
                <span className="font-mono tabular-nums text-xs text-amber-700 dark:text-amber-400">
                  {queuedSweepCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="px-2">
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
            {profile?.displayName || user.displayName || 'Treasury Operator'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {user.email || 'Verified account'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside className="w-[264px] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Strict single-row Top Bar (Breadcrumb left, 1 primary action right) */}
        <header className="sticky top-0 z-30 h-16 px-6 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap shrink-0">
                RelayVault
              </span>
              <span
                className="text-slate-300 dark:text-slate-700 hidden sm:inline"
                aria-hidden="true"
              >
                /
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!aggregateSweepPreview.canExecute || dataLoading}
            onClick={() => setSweepTargetSourceId(null)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>
              Capture &amp; Route
              {aggregateSweepPreview.grossUsd > 0
                ? ` · ${formatMoney(aggregateSweepPreview.grossUsd, 'USD')}`
                : ''}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 py-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              {currentNavItem.pageTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {currentNavItem.subtitle}
            </p>
          </div>
          {dataLoading ? (
            <div className="space-y-6 animate-pulse" aria-label="Loading workspace">
              <div className="h-28 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl" />
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-8 h-80 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl" />
                <div className="xl:col-span-4 h-80 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl" />
              </div>
              <div className="h-56 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl" />
            </div>
          ) : (
            <>
              {activeNav === 'overview' && (
                <OverviewView
                  sources={sources}
                  wallets={wallets}
                  sweeps={sweeps}
                  routingConfig={routingConfig}
                  sweepPreview={aggregateSweepPreview}
                  hasSeeded={Boolean(profile?.hasSeeded)}
                  busyAction={busyAction}
                  onSeedSample={handleSeedSample}
                  onSimulateAccrual={handleSimulateAccrual}
                  onOpenSweepModal={(sourceId) => setSweepTargetSourceId(sourceId ?? null)}
                  onNavigate={setActiveNav}
                  onOpenAddSource={() => {
                    setAutoOpenAddSource(true);
                    setActiveNav('sources');
                  }}
                  darkMode={darkMode}
                />
              )}

              {activeNav === 'sources' && (
                <SourcesView
                  sources={sources}
                  hasActiveWallet={activeWalletCount > 0}
                  unit={routingConfig.currencyDisplay}
                  busyAction={busyAction}
                  autoOpenCreate={autoOpenAddSource}
                  onConsumeAutoOpen={() => setAutoOpenAddSource(false)}
                  onCreateSource={handleCreateSource}
                  onUpdateSource={handleUpdateSource}
                  onToggleStatus={handleToggleSourceStatus}
                  onDeleteSource={handleDeleteSource}
                  onSimulateAccrual={handleSimulateAccrual}
                  onSweepSource={(sourceId) => setSweepTargetSourceId(sourceId)}
                />
              )}

              {activeNav === 'wallets' && (
                <WalletsView
                  wallets={wallets}
                  unit={routingConfig.currencyDisplay}
                  onCreateWallet={handleCreateWallet}
                  onUpdateWallet={handleUpdateWallet}
                  onRebalanceWallets={handleRebalanceWallets}
                  onToggleStatus={handleToggleWalletStatus}
                  onDeleteWallet={handleDeleteWallet}
                />
              )}

              {activeNav === 'routing' && (
                <RoutingView
                  sources={sources}
                  wallets={wallets}
                  config={routingConfig}
                  onSaveConfig={handleSaveRouting}
                  onOpenSweepModal={() => setSweepTargetSourceId(null)}
                />
              )}

              {activeNav === 'ledger' && (
                <LedgerView
                  sweeps={sweeps}
                  unit={routingConfig.currencyDisplay}
                  onFinalizeQueued={handleFinalizeQueued}
                />
              )}
            </>
          )}
        </main>

        {/* Quiet Transparency Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <p>
              Simulation &amp; tracking mode — browsers cannot extract real funds from raw network
              traffic or execute external on-chain payouts. All sweeps are saved as simulated
              ledger entries using public addresses only.
            </p>
            <span className="whitespace-nowrap shrink-0">RelayVault</span>
          </div>
        </footer>
      </div>

      {/* Capture & Route Confirmation Modal */}
      {modalSweepPreview && (
        <SweepConfirmModal
          preview={modalSweepPreview}
          unit={routingConfig.currencyDisplay}
          isSingleSource={Boolean(sweepTargetSourceId)}
          onClose={() => setSweepTargetSourceId(undefined)}
          onConfirm={handleConfirmSweep}
        />
      )}

      {/* Ephemeral Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg flex items-center justify-between gap-4"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 dark:text-slate-600 hover:text-white dark:hover:text-slate-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
