import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Save, ShieldAlert } from 'lucide-react';
import { computeSweepPreview } from '../lib/routingEngine';
import {
  BLUEPRINT_LIMITS,
  CADENCE_LABELS,
  formatMoney,
  maskAddress,
  NETWORK_META,
  roundCents,
  type BandwidthSource,
  type CurrencyDisplay,
  type RoutingCadence,
  type RoutingConfig,
  type WalletVault,
} from '../types/relay';

interface RoutingViewProps {
  sources: BandwidthSource[];
  wallets: WalletVault[];
  config: Omit<RoutingConfig, 'ownerId'>;
  onSaveConfig: (
    next: Omit<RoutingConfig, 'ownerId' | 'createdAt' | 'updatedAt'>,
    walletSplits: Array<{ id: string; allocationPct: number }>,
  ) => Promise<void>;
  onOpenSweepModal: () => void;
}

export function RoutingView({
  sources,
  wallets,
  config,
  onSaveConfig,
  onOpenSweepModal,
}: RoutingViewProps) {
  const [draft, setDraft] = useState<Omit<RoutingConfig, 'ownerId' | 'createdAt' | 'updatedAt'>>({
    autoRouteEnabled: config.autoRouteEnabled,
    minThresholdUsd: config.minThresholdUsd,
    cadence: config.cadence,
    maxFeePct: config.maxFeePct,
    estimatedFeePct: config.estimatedFeePct,
    consolidateSmallBalances: config.consolidateSmallBalances,
    slaPriorityWalletId: config.slaPriorityWalletId ?? '',
    currencyDisplay: config.currencyDisplay,
  });

  const activeWallets = useMemo(
    () => wallets.filter((w) => w.status === 'active'),
    [wallets],
  );

  const [splits, setSplits] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const w of wallets) {
      map[w.id] = w.allocationPct;
    }
    return map;
  });

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft({
      autoRouteEnabled: config.autoRouteEnabled,
      minThresholdUsd: config.minThresholdUsd,
      cadence: config.cadence,
      maxFeePct: config.maxFeePct,
      estimatedFeePct: config.estimatedFeePct,
      consolidateSmallBalances: config.consolidateSmallBalances,
      slaPriorityWalletId: config.slaPriorityWalletId ?? '',
      currencyDisplay: config.currencyDisplay,
    });
  }, [config]);

  useEffect(() => {
    const next: Record<string, number> = {};
    for (const w of wallets) {
      next[w.id] = w.allocationPct;
    }
    setSplits(next);
  }, [wallets]);

  const draftWallets = useMemo(
    () =>
      wallets.map((w) => ({
        ...w,
        allocationPct: splits[w.id] ?? w.allocationPct,
      })),
    [wallets, splits],
  );

  const totalDraftSplit = useMemo(
    () =>
      roundCents(
        activeWallets.reduce((sum, w) => sum + (Number(splits[w.id]) || 0), 0),
      ),
    [activeWallets, splits],
  );

  const livePreview = useMemo(
    () => computeSweepPreview(sources, draftWallets, draft),
    [sources, draftWallets, draft],
  );

  const hasChanges = useMemo(() => {
    const configChanged =
      draft.autoRouteEnabled !== config.autoRouteEnabled ||
      draft.minThresholdUsd !== config.minThresholdUsd ||
      draft.cadence !== config.cadence ||
      draft.maxFeePct !== config.maxFeePct ||
      draft.estimatedFeePct !== config.estimatedFeePct ||
      draft.consolidateSmallBalances !== config.consolidateSmallBalances ||
      (draft.slaPriorityWalletId ?? '') !== (config.slaPriorityWalletId ?? '') ||
      draft.currencyDisplay !== config.currencyDisplay;

    const splitChanged = activeWallets.some(
      (w) => roundCents(splits[w.id] ?? w.allocationPct) !== roundCents(w.allocationPct),
    );
    return configChanged || splitChanged;
  }, [draft, config, activeWallets, splits]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const changedSplits = activeWallets
        .filter((w) => roundCents(splits[w.id] ?? w.allocationPct) !== roundCents(w.allocationPct))
        .map((w) => ({
          id: w.id,
          allocationPct: Math.min(100, Math.max(0, roundCents(splits[w.id] ?? w.allocationPct))),
        }));
      await onSaveConfig(draft, changedSplits);
    } finally {
      setSaving(false);
    }
  };

  const distributeEvenly = () => {
    if (activeWallets.length === 0) return;
    const next: Record<string, number> = { ...splits };
    let assigned = 0;
    activeWallets.forEach((w, idx) => {
      if (idx === activeWallets.length - 1) {
        next[w.id] = Math.max(0, roundCents(100 - assigned));
      } else {
        const share = roundCents(100 / activeWallets.length);
        next[w.id] = share;
        assigned = roundCents(assigned + share);
      }
    });
    setSplits(next);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Configuration Form */}
      <form
        onSubmit={handleSave}
        className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-6 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Automated Routing Policy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Define when unclaimed bandwidth credits qualify for automatic capture and vault splits
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={draft.autoRouteEnabled}
            onClick={() => setDraft((d) => ({ ...d, autoRouteEnabled: !d.autoRouteEnabled }))}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              draft.autoRouteEnabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span className="sr-only">Toggle automatic routing</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                draft.autoRouteEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Minimum sweep threshold (USD)
              </label>
              <input
                type="number"
                min={BLUEPRINT_LIMITS.THRESHOLD_MIN}
                max={BLUEPRINT_LIMITS.THRESHOLD_MAX}
                step="1"
                value={draft.minThresholdUsd}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    minThresholdUsd: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Routing cadence
              </label>
              <select
                value={draft.cadence}
                onChange={(e) => setDraft({ ...draft, cadence: e.target.value as RoutingCadence })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(CADENCE_LABELS) as RoutingCadence[]).map((key) => (
                  <option key={key} value={key}>
                    {CADENCE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Max fee ceiling guard (%)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.FEE_MAX_PCT}
                step="0.05"
                value={draft.maxFeePct}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxFeePct: Math.min(15, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Sweeps exceeding this percentage flag for queueing instead of instant settlement.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Simulated network fee (%)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.FEE_MAX_PCT}
                step="0.05"
                value={draft.estimatedFeePct}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    estimatedFeePct: Math.min(15, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Adjust above the ceiling to test the fee-guard queueing flow.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                ISP SLA rebate priority vault
              </label>
              <select
                value={draft.slaPriorityWalletId ?? ''}
                onChange={(e) => setDraft({ ...draft, slaPriorityWalletId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="">Use standard split rules</option>
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label} ({NETWORK_META[w.network]?.shortLabel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Display denomination
              </label>
              <select
                value={draft.currencyDisplay}
                onChange={(e) =>
                  setDraft({ ...draft, currencyDisplay: e.target.value as CurrencyDisplay })
                }
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="USD">USD ($)</option>
                <option value="USDC">USDC</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={draft.consolidateSmallBalances}
              onChange={(e) =>
                setDraft({ ...draft, consolidateSmallBalances: e.target.checked })
              }
              className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
            />
            <span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Consolidate sub-dollar balances
              </span>{' '}
              — Include pools holding less than $1.00 when the aggregate sweep runs.
            </span>
          </label>
        </div>

        {/* Interactive Split Weights */}
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Destination Split Weights
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total active weight:{' '}
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    Math.abs(totalDraftSplit - 100) < 0.05
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {totalDraftSplit.toFixed(1)}%
                </span>
              </p>
            </div>
            {activeWallets.length > 1 && (
              <button
                type="button"
                onClick={distributeEvenly}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Split evenly
              </button>
            )}
          </div>

          {activeWallets.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No active wallet vaults configured. Add or activate a vault first.
            </p>
          ) : (
            <div className="space-y-3">
              {activeWallets.map((w) => {
                const val = splits[w.id] ?? w.allocationPct;
                return (
                  <div
                    key={w.id}
                    className="grid grid-cols-12 items-center gap-3 text-xs"
                  >
                    <div className="col-span-5 min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {w.label}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">
                        {NETWORK_META[w.network]?.shortLabel}
                      </p>
                    </div>
                    <div className="col-span-5">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        aria-label={`Allocation percentage for ${w.label}`}
                        value={val}
                        onChange={(e) =>
                          setSplits((prev) => ({ ...prev, [w.id]: Number(e.target.value) }))
                        }
                        className="w-full accent-teal-600 cursor-pointer"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        aria-label={`Exact allocation percentage for ${w.label}`}
                        value={val}
                        onChange={(e) =>
                          setSplits((prev) => ({
                            ...prev,
                            [w.id]: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-4 flex items-center justify-between gap-4 bg-slate-50/60 dark:bg-slate-900/40 rounded-b-xl">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {hasChanges ? 'Unsaved policy changes' : 'Policy synced to Firestore'}
          </span>
          <button
            type="submit"
            disabled={saving || !hasChanges}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save routing rules'}
          </button>
        </div>
      </form>

      {/* Live Routing Simulator Preview */}
      <aside className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Live Sweep Evaluation
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dry-run output against your current unclaimed balances using these rules
          </p>
        </div>

        <div className="flex items-start gap-2.5 text-xs">
          {livePreview.canExecute && livePreview.meetsThreshold && livePreview.withinFeeCeiling ? (
            <>
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Ready for auto-route settlement · Threshold and fee guard both passed.
              </span>
            </>
          ) : (
            <>
              <ShieldAlert
                className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                {livePreview.blockReason ?? 'Waiting for eligible balance.'}
              </span>
            </>
          )}
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-2.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Eligible sources</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {livePreview.eligibleSources.length}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Gross unclaimed</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {formatMoney(livePreview.grossUsd, draft.currencyDisplay)}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">
              Estimated fee ({livePreview.feePct.toFixed(2)}%)
            </dt>
            <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              −{formatMoney(livePreview.feeUsd, draft.currencyDisplay)}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <dt className="font-medium text-slate-900 dark:text-slate-100">Net to route</dt>
            <dd className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
              {formatMoney(livePreview.netUsd, draft.currencyDisplay)}
            </dd>
          </div>
        </dl>

        {livePreview.allocations.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-3">
              Computed wallet breakdown
            </p>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {livePreview.allocations.map((a) => (
                <li key={a.walletId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {a.walletLabel}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {NETWORK_META[a.network]?.shortLabel} · {maskAddress(a.publicAddress)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(a.amountUsd, draft.currencyDisplay)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {a.pct.toFixed(1)}%
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          disabled={!livePreview.canExecute || hasChanges}
          onClick={onOpenSweepModal}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
        >
          <span>
            {hasChanges ? 'Save rules to execute sweep' : 'Execute evaluated sweep'}
          </span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </aside>
    </div>
  );
}
