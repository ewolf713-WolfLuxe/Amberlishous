import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Search, Trash2, Wifi, X } from 'lucide-react';
import type { SourceInput } from '../lib/relayService';
import {
  BLUEPRINT_LIMITS,
  formatCompactNumber,
  formatMoney,
  formatShortDate,
  PROVIDER_META,
  type BandwidthSource,
  type CurrencyDisplay,
  type ProviderId,
  type SourceStatus,
} from '../types/relay';

interface NetworkInfoSnapshot {
  supported: boolean;
  downlinkMbps: number | null;
  rttMs: number | null;
  effectiveType: string | null;
  saveData: boolean;
}

function readBrowserConnection(): NetworkInfoSnapshot {
  const nav = navigator as Navigator & {
    connection?: {
      downlink?: number;
      rtt?: number;
      effectiveType?: string;
      saveData?: boolean;
    };
  };
  if (!nav.connection) {
    return {
      supported: false,
      downlinkMbps: null,
      rttMs: null,
      effectiveType: null,
      saveData: false,
    };
  }
  return {
    supported: true,
    downlinkMbps: typeof nav.connection.downlink === 'number' ? nav.connection.downlink : null,
    rttMs: typeof nav.connection.rtt === 'number' ? nav.connection.rtt : null,
    effectiveType: nav.connection.effectiveType ?? null,
    saveData: Boolean(nav.connection.saveData),
  };
}

interface SourcesViewProps {
  sources: BandwidthSource[];
  hasActiveWallet: boolean;
  unit: CurrencyDisplay;
  busyAction: string | null;
  autoOpenCreate: boolean;
  onConsumeAutoOpen: () => void;
  onCreateSource: (input: SourceInput) => Promise<void>;
  onUpdateSource: (id: string, input: SourceInput) => Promise<void>;
  onToggleStatus: (id: string, nextStatus: SourceStatus) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onSimulateAccrual: () => Promise<void>;
  onSweepSource: (sourceId: string) => void;
}

const EMPTY_FORM: SourceInput = {
  name: '',
  provider: 'grass',
  region: 'US-West (Oregon)',
  status: 'active',
  capacityMbps: 500,
  sharedGb: 0,
  ratePerGbUsd: 0.14,
  unclaimedUsd: 0,
  endpointRef: '',
};

export function SourcesView({
  sources,
  hasActiveWallet,
  unit,
  busyAction,
  autoOpenCreate,
  onConsumeAutoOpen,
  onCreateSource,
  onUpdateSource,
  onToggleStatus,
  onDeleteSource,
  onSimulateAccrual,
  onSweepSource,
}: SourcesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SourceStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BandwidthSource | null>(null);
  const [form, setForm] = useState<SourceInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [conn, setConn] = useState<NetworkInfoSnapshot>(() => readBrowserConnection());

  useEffect(() => {
    if (autoOpenCreate) {
      setEditing(null);
      setForm(EMPTY_FORM);
      setFormError(null);
      setModalOpen(true);
      onConsumeAutoOpen();
    }
  }, [autoOpenCreate, onConsumeAutoOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sources.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        (PROVIDER_META[s.provider]?.label.toLowerCase().includes(q) ?? false) ||
        (s.endpointRef?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [sources, search, statusFilter]);

  const activeCount = useMemo(
    () => sources.filter((s) => s.status === 'active').length,
    [sources],
  );

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (src: BandwidthSource) => {
    setEditing(src);
    setForm({
      name: src.name,
      provider: src.provider,
      region: src.region,
      status: src.status,
      capacityMbps: src.capacityMbps,
      sharedGb: src.sharedGb,
      ratePerGbUsd: src.ratePerGbUsd,
      unclaimedUsd: src.unclaimedUsd,
      endpointRef: src.endpointRef ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Enter a name for this bandwidth source.');
      return;
    }
    if (!form.region.trim()) {
      setFormError('Enter a region or location label.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await onUpdateSource(editing.id, form);
      } else {
        await onCreateSource(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save source.');
    } finally {
      setSaving(false);
    }
  };

  const handleProviderChange = (provider: ProviderId) => {
    setForm((prev) => ({
      ...prev,
      provider,
      ratePerGbUsd: editing ? prev.ratePerGbUsd : PROVIDER_META[provider].defaultRate,
    }));
  };

  const statusTextClass = (st: SourceStatus) => {
    if (st === 'active') return 'text-emerald-700 dark:text-emerald-400';
    if (st === 'paused') return 'text-amber-700 dark:text-amber-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  return (
    <div className="space-y-6">
      {/* Real Local Browser Connection Snapshot */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Wifi className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              This device link
            </span>
            <span aria-hidden="true"> · </span>
            {conn.supported ? (
              <span className="font-mono tabular-nums">
                Downlink {conn.downlinkMbps !== null ? `${conn.downlinkMbps} Mbps` : 'N/A'}
                {' · '}RTT {conn.rttMs !== null ? `${conn.rttMs} ms` : 'N/A'}
                {conn.effectiveType ? ` · ${conn.effectiveType.toUpperCase()}` : ''}
                {conn.saveData ? ' · Save-Data on' : ''}
              </span>
            ) : (
              <span>
                Browser Network Information API is restricted in this browser (read-only snapshot)
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setConn(readBrowserConnection())}
          className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Refresh link info
        </button>
      </section>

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
              placeholder="Search sources or region…"
              aria-label="Search bandwidth sources"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by status"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
          >
            {(['all', 'active', 'paused', 'archived'] as const).map((st) => (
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

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSimulateAccrual}
            disabled={activeCount === 0 || busyAction === 'accrual'}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'accrual' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {busyAction === 'accrual' ? 'Scanning…' : 'Simulate accrual'}
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add source
          </button>
        </div>
      </div>

      {/* High-density Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {sources.length === 0
                ? 'No bandwidth sources configured yet.'
                : 'No sources match your current filter.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
              {sources.length === 0
                ? 'Add a DePIN relay node, residential sharing pool, or ISP SLA credit pool to track unclaimed rewards.'
                : 'Clear your search query or select a different status tab.'}
            </p>
            {sources.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add first source
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-2.5 px-6 font-medium">Source</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Capacity</th>
                  <th className="py-2.5 px-4 font-medium text-right">Shared GB</th>
                  <th className="py-2.5 px-4 font-medium text-right">Unclaimed</th>
                  <th className="py-2.5 px-4 font-medium text-right">Lifetime</th>
                  <th className="py-2.5 px-4 font-medium text-right">Last sweep</th>
                  <th className="py-2.5 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((src) => (
                  <tr
                    key={src.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {src.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {PROVIDER_META[src.provider]?.label ?? src.provider}
                        <span aria-hidden="true"> · </span>
                        {src.region}
                        {src.endpointRef ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">{src.endpointRef}</span>
                          </>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium capitalize ${statusTextClass(src.status)}`}>
                        {src.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {src.capacityMbps.toLocaleString()} Mbps
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCompactNumber(src.sharedGb)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatMoney(src.unclaimedUsd, unit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatMoney(src.lifetimeCapturedUsd, unit)}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {src.lastSweepAt ? formatShortDate(src.lastSweepAt) : '—'}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      {confirmDeleteId === src.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteSource(src.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-3 text-xs">
                          {src.unclaimedUsd >= 0.01 && src.status !== 'archived' && (
                            <button
                              type="button"
                              disabled={!hasActiveWallet}
                              onClick={() => onSweepSource(src.id)}
                              className="font-medium text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-40 cursor-pointer"
                            >
                              Capture
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onToggleStatus(
                                src.id,
                                src.status === 'active' ? 'paused' : 'active',
                              )
                            }
                            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            {src.status === 'active' ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(src)}
                            aria-label={`Edit ${src.name}`}
                            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(src.id)}
                            aria-label={`Delete ${src.name}`}
                            className="text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Source Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="source-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2
                id="source-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editing ? 'Edit bandwidth source' : 'Add bandwidth source'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Source name
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.SOURCE_NAME_MAX}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Home Fiber Relay"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Provider / pool type
                  </label>
                  <select
                    value={form.provider}
                    onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(PROVIDER_META) as ProviderId[]).map((key) => (
                      <option key={key} value={key}>
                        {PROVIDER_META[key].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Region
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.SOURCE_REGION_MAX}
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    placeholder="e.g. US-West (Oregon)"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Capacity (Mbps)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.CAPACITY_MAX}
                    step="1"
                    value={form.capacityMbps}
                    onChange={(e) =>
                      setForm({ ...form, capacityMbps: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Rate ($ / GB)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.RATE_MAX}
                    step="0.01"
                    value={form.ratePerGbUsd}
                    onChange={(e) =>
                      setForm({ ...form, ratePerGbUsd: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Shared GB
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.SHARED_GB_MAX}
                    step="0.1"
                    value={form.sharedGb}
                    onChange={(e) =>
                      setForm({ ...form, sharedGb: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Unclaimed balance (USD)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.AMOUNT_MAX}
                    step="0.01"
                    value={form.unclaimedUsd}
                    onChange={(e) =>
                      setForm({ ...form, unclaimedUsd: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as SourceStatus })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Node alias or ticket reference (optional)
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.SOURCE_ENDPOINT_MAX}
                  value={form.endpointRef ?? ''}
                  onChange={(e) => setForm({ ...form, endpointRef: e.target.value })}
                  placeholder="e.g. node-pdx-01 or SLA-2026-4412"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Add source'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
