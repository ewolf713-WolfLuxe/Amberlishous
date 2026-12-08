import { useMemo, useState } from 'react';
import { ArrowUpDown, Check, Copy, Download, Search, X } from 'lucide-react';
import { exportSweepsToCsv, exportSweepsToJson } from '../lib/exportUtils';
import {
  formatMoney,
  formatTimestamp,
  maskAddress,
  NETWORK_META,
  TRIGGER_LABELS,
  type CurrencyDisplay,
  type PayoutSweep,
  type SweepStatus,
} from '../types/relay';

interface LedgerViewProps {
  sweeps: PayoutSweep[];
  unit: CurrencyDisplay;
  onFinalizeQueued: (sweep: PayoutSweep, targetStatus: 'settled' | 'cancelled') => Promise<void>;
}

type SortField = 'date' | 'net';

export function LedgerView({ sweeps, unit, onFinalizeQueued }: LedgerViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SweepStatus>('all');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [selected, setSelected] = useState<PayoutSweep | null>(null);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sweeps.filter((sw) => {
      if (statusFilter !== 'all' && sw.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sw.referenceCode.toLowerCase().includes(q) ||
        sw.sourceSummary.toLowerCase().includes(q) ||
        sw.primaryWalletLabel.toLowerCase().includes(q) ||
        (sw.note?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortField === 'net') {
        return sortAsc ? a.netUsd - b.netUsd : b.netUsd - a.netUsd;
      }
      const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return sortAsc ? ta - tb : tb - ta;
    });
  }, [sweeps, search, statusFilter, sortField, sortAsc]);

  // Keep open drawer synchronized with live snapshot
  const activeReceipt = useMemo(
    () => (selected ? sweeps.find((s) => s.id === selected.id) ?? selected : null),
    [selected, sweeps],
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAddr(text);
      setTimeout(() => setCopiedAddr((p) => (p === text ? null : p)), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const statusLabel = (status: SweepStatus) => {
    if (status === 'settled') return 'Settled (Sim)';
    if (status === 'queued') return 'Queued';
    return 'Cancelled';
  };

  const statusColor = (status: SweepStatus) => {
    if (status === 'settled') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'queued') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  const handleFinalize = async (target: 'settled' | 'cancelled') => {
    if (!activeReceipt || activeReceipt.status !== 'queued') return;
    setUpdatingStatus(true);
    try {
      await onFinalizeQueued(activeReceipt, target);
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt code, source…"
              aria-label="Search payout ledger"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by sweep status"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
          >
            {(['all', 'settled', 'queued', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportSweepsToCsv(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportSweepsToJson(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {sweeps.length === 0
                ? 'No payout sweeps recorded yet.'
                : 'No receipts match your filter criteria.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {sweeps.length === 0
                ? 'Execute your first capture sweep to generate an immutable simulated receipt.'
                : 'Try clearing your search term or selecting All statuses.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-2.5 px-6 font-medium">Reference</th>
                  <th className="py-2.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      Date
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Sources · Primary vault</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gross</th>
                  <th className="py-2.5 px-4 font-medium text-right">Fee</th>
                  <th className="py-2.5 px-6 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('net')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer ml-auto"
                    >
                      Net routed
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((sw) => (
                  <tr
                    key={sw.id}
                    onClick={() => setSelected(sw)}
                    className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-6 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {sw.referenceCode}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatTimestamp(sw.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium ${statusColor(sw.status)}`}>
                        {statusLabel(sw.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {sw.sourceCount} source{sw.sourceCount === 1 ? '' : 's'}
                      <span aria-hidden="true"> → </span>
                      {sw.primaryWalletLabel}
                      {sw.allocations.length > 1 ? ` +${sw.allocations.length - 1}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatMoney(sw.grossUsd, unit)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatMoney(sw.feeUsd, unit)}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(sw.netUsd, unit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Receipt Detail Slide-Over Drawer */}
      {activeReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-drawer-title"
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md h-full bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Simulated audit receipt</p>
                <h2
                  id="receipt-drawer-title"
                  className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5"
                >
                  {activeReceipt.referenceCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close receipt details"
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Net routed amount</p>
                <p className="font-mono tabular-nums text-3xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
                  {formatMoney(activeReceipt.netUsd, unit)}
                </p>
                <p className="text-xs mt-1.5">
                  <span className={`font-medium ${statusColor(activeReceipt.status)}`}>
                    {statusLabel(activeReceipt.status)}
                  </span>
                  <span className="text-slate-400" aria-hidden="true"> · </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {TRIGGER_LABELS[activeReceipt.triggerType] ?? activeReceipt.triggerType}
                  </span>
                </p>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Recorded at</dt>
                  <dd className="text-slate-900 dark:text-slate-100 text-right">
                    {formatTimestamp(activeReceipt.createdAt)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Gross captured</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMoney(activeReceipt.grossUsd, unit)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Estimated fee</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    −{formatMoney(activeReceipt.feeUsd, unit)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Sources swept</dt>
                  <dd className="text-slate-900 dark:text-slate-100 text-right max-w-[230px]">
                    {activeReceipt.sourceSummary}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Ledger lock</dt>
                  <dd className="text-slate-700 dark:text-slate-300 text-right">
                    {activeReceipt.status === 'queued'
                      ? 'Awaiting final settlement'
                      : 'Terminal — immutable in Firestore'}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  Wallet allocation breakdown ({activeReceipt.allocations.length})
                </h3>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                  {activeReceipt.allocations.map((alloc) => (
                    <li key={alloc.walletId} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {alloc.walletLabel}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {NETWORK_META[alloc.network]?.label ?? alloc.network}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopy(alloc.publicAddress)}
                          className="mt-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <span>{maskAddress(alloc.publicAddress)}</span>
                          {copiedAddr === alloc.publicAddress ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {formatMoney(alloc.amountUsd, unit)}
                        </p>
                        <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                          {alloc.pct.toFixed(1)}%
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {activeReceipt.note && (
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Note</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeReceipt.note}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                Simulated record (`isSimulated: true`). No live bank wire or blockchain transaction
                was broadcast by the browser.
              </p>
            </div>

            {activeReceipt.status === 'queued' && (
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleFinalize('settled')}
                  className="flex-1 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {updatingStatus ? 'Updating…' : 'Settle sweep now'}
                </button>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleFinalize('cancelled')}
                  className="px-4 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel sweep
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
