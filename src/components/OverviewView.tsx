import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ArrowUpRight, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { buildVolumeSeries, type SweepPreview } from '../lib/routingEngine';
import {
  CADENCE_LABELS,
  formatCompactNumber,
  formatMoney,
  NETWORK_META,
  PROVIDER_META,
  type BandwidthSource,
  type NavSection,
  type PayoutSweep,
  type RoutingConfig,
  type WalletVault,
} from '../types/relay';

interface OverviewViewProps {
  sources: BandwidthSource[];
  wallets: WalletVault[];
  sweeps: PayoutSweep[];
  routingConfig: Omit<RoutingConfig, 'ownerId'>;
  sweepPreview: SweepPreview;
  hasSeeded: boolean;
  busyAction: string | null;
  onSeedSample: () => Promise<void>;
  onSimulateAccrual: () => Promise<void>;
  onOpenSweepModal: (sourceId?: string) => void;
  onNavigate: (section: NavSection) => void;
  onOpenAddSource: () => void;
  darkMode: boolean;
}

export function OverviewView({
  sources,
  wallets,
  sweeps,
  routingConfig,
  sweepPreview,
  hasSeeded,
  busyAction,
  onSeedSample,
  onSimulateAccrual,
  onOpenSweepModal,
  onNavigate,
  onOpenAddSource,
  darkMode,
}: OverviewViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const unit = routingConfig.currencyDisplay;

  const metrics = useMemo(() => {
    const activeSources = sources.filter((s) => s.status === 'active');
    const unclaimedTotal = sources
      .filter((s) => s.status !== 'archived')
      .reduce((sum, s) => sum + s.unclaimedUsd, 0);
    const lifetimeCaptured = sources.reduce((sum, s) => sum + s.lifetimeCapturedUsd, 0);
    const totalVaultReceived = wallets.reduce((sum, w) => sum + w.totalReceivedUsd, 0);
    const totalSharedGb = sources.reduce((sum, s) => sum + s.sharedGb, 0);
    const queuedCount = sweeps.filter((sw) => sw.status === 'queued').length;
    const activeWallets = wallets.filter((w) => w.status === 'active').length;

    return {
      activeCount: activeSources.length,
      totalSourceCount: sources.length,
      unclaimedTotal,
      lifetimeCaptured,
      totalVaultReceived,
      totalSharedGb,
      queuedCount,
      activeWallets,
    };
  }, [sources, wallets, sweeps]);

  const series = useMemo(
    () => buildVolumeSeries(sources, sweeps, rangeDays),
    [sources, sweeps, rangeDays],
  );

  const thresholdPct =
    routingConfig.minThresholdUsd > 0
      ? Math.min(100, Math.round((metrics.unclaimedTotal / routingConfig.minThresholdUsd) * 100))
      : 100;

  const claimableSources = useMemo(
    () =>
      sources
        .filter((s) => s.status !== 'archived' && s.unclaimedUsd > 0)
        .sort((a, b) => b.unclaimedUsd - a.unclaimedUsd),
    [sources],
  );

  // Welcoming empty workspace state for first-time users
  if (sources.length === 0 && wallets.length === 0 && sweeps.length === 0) {
    return (
      <div className="space-y-8">
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 sm:p-10">
          <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-2">
            Empty treasury workspace
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 [text-wrap:balance] max-w-2xl mb-3">
            Start tracking unclaimed bandwidth rewards and automated wallet splits.
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed mb-8">
            Load a realistic sample portfolio (4 bandwidth pools, 3 public wallet vaults, routing
            rules, and 2 simulated sweep receipts) to explore the full workflow immediately, or add
            your own bandwidth source from scratch.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {!hasSeeded && (
              <button
                type="button"
                onClick={onSeedSample}
                disabled={busyAction === 'seed'}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                {busyAction === 'seed' ? 'Loading sample portfolio…' : 'Load sample portfolio'}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddSource}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add first source
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wallets')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Configure wallet vaults
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 4-column unboxed tabular KPI strip separated by hairline borders */}
      <section
        aria-label="Key treasury metrics"
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Unclaimed Ready
          </p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
            {formatMoney(metrics.unclaimedTotal, unit)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {claimableSources.length} source{claimableSources.length === 1 ? '' : 's'} with balance
            <span aria-hidden="true"> · </span>
            <span
              className={
                sweepPreview.meetsThreshold
                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                  : 'text-amber-700 dark:text-amber-400 font-medium'
              }
            >
              {sweepPreview.meetsThreshold ? 'Threshold met' : `${thresholdPct}% of floor`}
            </span>
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Lifetime Captured
          </p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
            {formatMoney(metrics.lifetimeCaptured, unit)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {formatCompactNumber(metrics.totalSharedGb)} GB logged
            <span aria-hidden="true"> · </span>
            Simulated
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Net Routed to Vaults
          </p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
            {formatMoney(metrics.totalVaultReceived, unit)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {metrics.activeWallets} active vault{metrics.activeWallets === 1 ? '' : 's'}
            <span aria-hidden="true"> · </span>
            {sweeps.length} receipt{sweeps.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Auto-Route Policy
          </p>
          <p className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
            {routingConfig.autoRouteEnabled ? 'Armed' : 'Paused'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Floor {formatMoney(routingConfig.minThresholdUsd, 'USD')}
            <span aria-hidden="true"> · </span>
            Max fee {routingConfig.maxFeePct.toFixed(1)}%
          </p>
        </div>
      </section>

      {/* Dominant Visual Anchor: Capture & Accrual Flow Chart + Auto-Sweep Readiness Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Capture &amp; Unclaimed Flow
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daily simulated payout captures versus rolling unclaimed bandwidth balance ({unit})
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart timeframe"
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
            >
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    rangeDays === days
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>
          </div>

          <div className="w-full h-[270px] mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="capturedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={darkMode ? 0.35 : 0.22} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="unclaimedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#64748b" stopOpacity={darkMode ? 0.25 : 0.14} />
                    <stop offset="95%" stopColor="#64748b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                />
                <XAxis
                  dataKey="dateLabel"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                  minTickGap={22}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                  tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: darkMode ? '#f1f5f9' : '#0f172a',
                  }}
                  formatter={(value, name) => [
                    formatMoney(Number(value ?? 0), unit),
                    name === 'capturedUsd' ? 'Captured & routed' : 'Unclaimed balance',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="unclaimedUsd"
                  stroke={darkMode ? '#94a3b8' : '#64748b'}
                  strokeWidth={1.75}
                  fill="url(#unclaimedFill)"
                />
                <Area
                  type="monotone"
                  dataKey="capturedUsd"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fill="url(#capturedFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-teal-600 inline-block" aria-hidden="true" />
              Captured &amp; routed
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-slate-500 inline-block" aria-hidden="true" />
              Unclaimed balance
            </span>
            <span className="ml-auto font-mono tabular-nums">
              {metrics.activeCount}/{metrics.totalSourceCount} sources active
            </span>
          </div>
        </section>

        {/* Auto-Sweep Readiness Panel */}
        <section className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Sweep Readiness
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('routing')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit rules
              </button>
            </div>

            <div className="mb-5">
              <div className="flex items-baseline justify-between text-xs mb-2">
                <span className="text-slate-600 dark:text-slate-400">Threshold progress</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {formatMoney(metrics.unclaimedTotal, 'USD')} /{' '}
                  {formatMoney(routingConfig.minThresholdUsd, 'USD')}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-transform duration-200 origin-left"
                  style={{ width: `${thresholdPct}%` }}
                />
              </div>
            </div>

            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Cadence</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                  {CADENCE_LABELS[routingConfig.cadence]}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Estimated fee</dt>
                <dd
                  className={`font-mono tabular-nums font-medium text-right ${
                    sweepPreview.withinFeeCeiling
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {routingConfig.estimatedFeePct.toFixed(2)}% ({formatMoney(sweepPreview.feeUsd, 'USD')})
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Net payout preview</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 text-right">
                  {formatMoney(sweepPreview.netUsd, unit)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Queued sweeps</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right">
                  {metrics.queuedCount}
                </dd>
              </div>
            </dl>

            {sweepPreview.allocations.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  Next destination split
                </p>
                <ul className="space-y-1.5">
                  {sweepPreview.allocations.slice(0, 3).map((a) => (
                    <li
                      key={a.walletId}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {a.walletLabel} · {NETWORK_META[a.network]?.shortLabel}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {formatMoney(a.amountUsd, 'USD')} ({a.pct.toFixed(0)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="pt-5 mt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onOpenSweepModal()}
              disabled={!sweepPreview.canExecute || busyAction !== null}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>
                {sweepPreview.withinFeeCeiling ? 'Capture & route now' : 'Review fee-capped sweep'}
              </span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onSimulateAccrual}
              disabled={metrics.activeCount === 0 || busyAction === 'accrual'}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${busyAction === 'accrual' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {busyAction === 'accrual' ? 'Scanning accrual…' : 'Simulate bandwidth accrual'}
            </button>
          </div>
        </section>
      </div>

      {/* Pending Unclaimed Sources High-Density Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Pending Unclaimed Balances
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sources currently holding claimable credits eligible for wallet routing
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sources')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage all sources
          </button>
        </div>

        {claimableSources.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              All unclaimed bandwidth credits have been routed.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Run a simulated accrual scan or record new earnings on a source to stage your next
              sweep.
            </p>
            <button
              type="button"
              onClick={onSimulateAccrual}
              disabled={metrics.activeCount === 0 || busyAction === 'accrual'}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Simulate accrual
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-2.5 px-6 font-medium">Source</th>
                  <th className="py-2.5 px-4 font-medium">Provider · Region</th>
                  <th className="py-2.5 px-4 font-medium text-right">Shared GB</th>
                  <th className="py-2.5 px-4 font-medium text-right">Rate / GB</th>
                  <th className="py-2.5 px-4 font-medium text-right">Unclaimed</th>
                  <th className="py-2.5 px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {claimableSources.map((src) => (
                  <tr
                    key={src.id}
                    className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-6 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {src.name}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {PROVIDER_META[src.provider]?.label ?? src.provider}
                      <span aria-hidden="true"> · </span>
                      {src.region}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCompactNumber(src.sharedGb)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      ${src.ratePerGbUsd.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatMoney(src.unclaimedUsd, unit)}
                    </td>
                    <td className="py-2.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenSweepModal(src.id)}
                        disabled={wallets.filter((w) => w.status === 'active').length === 0}
                        className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        Capture
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
