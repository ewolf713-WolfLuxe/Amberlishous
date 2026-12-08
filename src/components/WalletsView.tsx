import { useMemo, useState } from 'react';
import { Check, Copy, Lock, Pencil, Plus, Scale, Trash2, X } from 'lucide-react';
import type { WalletInput } from '../lib/relayService';
import { getTotalActiveAllocationPct } from '../lib/routingEngine';
import {
  BLUEPRINT_LIMITS,
  formatMoney,
  maskAddress,
  NETWORK_META,
  roundCents,
  validatePublicAddress,
  type CurrencyDisplay,
  type WalletNetwork,
  type WalletStatus,
  type WalletVault,
} from '../types/relay';

interface WalletsViewProps {
  wallets: WalletVault[];
  unit: CurrencyDisplay;
  onCreateWallet: (input: WalletInput) => Promise<void>;
  onUpdateWallet: (id: string, input: WalletInput) => Promise<void>;
  onRebalanceWallets: (updates: Array<{ id: string; allocationPct: number }>) => Promise<void>;
  onToggleStatus: (id: string, status: WalletStatus) => Promise<void>;
  onDeleteWallet: (id: string) => Promise<void>;
}

const BAR_COLORS = [
  'bg-teal-600',
  'bg-slate-700 dark:bg-slate-400',
  'bg-teal-400 dark:bg-teal-500',
  'bg-slate-400 dark:bg-slate-600',
  'bg-emerald-700',
];

const EMPTY_FORM: WalletInput = {
  label: '',
  network: 'base_usdc',
  publicAddress: '',
  allocationPct: 50,
  isPrimary: false,
  status: 'active',
};

export function WalletsView({
  wallets,
  unit,
  onCreateWallet,
  onUpdateWallet,
  onRebalanceWallets,
  onToggleStatus,
  onDeleteWallet,
}: WalletsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WalletVault | null>(null);
  const [form, setForm] = useState<WalletInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [normalizing, setNormalizing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeWallets = useMemo(
    () => wallets.filter((w) => w.status === 'active'),
    [wallets],
  );

  const totalActivePct = useMemo(() => getTotalActiveAllocationPct(wallets), [wallets]);
  const totalReceivedAll = useMemo(
    () => wallets.reduce((sum, w) => sum + w.totalReceivedUsd, 0),
    [wallets],
  );

  const liveAddressCheck = useMemo(() => {
    if (!form.publicAddress.trim()) return null;
    return validatePublicAddress(form.publicAddress);
  }, [form.publicAddress]);

  const openCreate = () => {
    const remaining = Math.max(0, roundCents(100 - totalActivePct));
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      allocationPct: wallets.length === 0 ? 100 : remaining || 20,
      isPrimary: wallets.length === 0,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (w: WalletVault) => {
    setEditing(w);
    setForm({
      label: w.label,
      network: w.network,
      publicAddress: w.publicAddress,
      allocationPct: w.allocationPct,
      isPrimary: w.isPrimary,
      status: w.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleCopy = async (id: string, addr: string) => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in iframe fallback ignored silently
    }
  };

  const handleNormalize = async () => {
    if (activeWallets.length === 0) return;
    setNormalizing(true);
    try {
      const sum = activeWallets.reduce((s, w) => s + Math.max(0, w.allocationPct), 0);
      let assigned = 0;
      const updates = activeWallets.map((w, idx) => {
        if (idx === activeWallets.length - 1) {
          return { id: w.id, allocationPct: Math.max(0, roundCents(100 - assigned)) };
        }
        const pct =
          sum > 0
            ? roundCents((Math.max(0, w.allocationPct) / sum) * 100)
            : roundCents(100 / activeWallets.length);
        assigned = roundCents(assigned + pct);
        return { id: w.id, allocationPct: pct };
      });
      await onRebalanceWallets(updates);
    } finally {
      setNormalizing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.label.trim()) {
      setFormError('Enter a vault label.');
      return;
    }
    const check = validatePublicAddress(form.publicAddress);
    if (!check.valid) {
      setFormError(check.error ?? 'Invalid public receive address.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await onUpdateWallet(editing.id, form);
      } else {
        await onCreateWallet(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save wallet vault.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Public Address Safety Notice */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 sm:mt-0 shrink-0" aria-hidden="true" />
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              Public receive addresses only
            </span>
            <span aria-hidden="true"> · </span>
            Never enter private keys, WIF strings, or recovery seed phrases. Both client validation
            and Firestore rules automatically reject spaces and 64-character hex secrets.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Add wallet vault
        </button>
      </section>

      {/* Split Allocation Overview Bar */}
      {wallets.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Payout Split Allocation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Total routed across all vaults:{' '}
                <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                  {formatMoney(totalReceivedAll, unit)}
                </span>
                <span aria-hidden="true"> · </span>
                Active weights sum to{' '}
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    Math.abs(totalActivePct - 100) < 0.05
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {totalActivePct.toFixed(1)}%
                </span>
              </p>
            </div>

            {activeWallets.length > 0 && Math.abs(totalActivePct - 100) >= 0.05 && (
              <button
                type="button"
                onClick={handleNormalize}
                disabled={normalizing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                {normalizing ? 'Normalizing…' : 'Normalize to 100%'}
              </button>
            )}
          </div>

          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
            {activeWallets.map((w, idx) => {
              const denom = totalActivePct > 0 ? totalActivePct : 100;
              const widthPct = Math.max(0, (w.allocationPct / denom) * 100);
              if (widthPct <= 0) return null;
              return (
                <div
                  key={w.id}
                  title={`${w.label}: ${w.allocationPct}%`}
                  className={`${BAR_COLORS[idx % BAR_COLORS.length]} h-full transition-all duration-200`}
                  style={{ width: `${widthPct}%` }}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3 text-xs text-slate-600 dark:text-slate-400">
            {activeWallets.map((w, idx) => (
              <span key={w.id} className="inline-flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-xs ${BAR_COLORS[idx % BAR_COLORS.length]} inline-block`}
                  aria-hidden="true"
                />
                <span className="text-slate-800 dark:text-slate-200 font-medium">{w.label}</span>
                <span className="font-mono tabular-nums">{w.allocationPct.toFixed(0)}%</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Vaults Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {wallets.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No destination wallet vaults yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
              Add at least one public receive address (USDC, Bitcoin Lightning, or ACH reference) to
              route captured rewards.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add first wallet vault
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-2.5 px-6 font-medium">Vault</th>
                  <th className="py-2.5 px-4 font-medium">Public Address</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Split %</th>
                  <th className="py-2.5 px-4 font-medium text-right">Received (Sim)</th>
                  <th className="py-2.5 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {wallets.map((w) => (
                  <tr
                    key={w.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {w.label}
                        {w.isPrimary && (
                          <span className="ml-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                            · Primary
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {NETWORK_META[w.network]?.label ?? w.network}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 font-mono text-xs text-slate-700 dark:text-slate-300">
                        <span title={w.publicAddress}>{maskAddress(w.publicAddress)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(w.id, w.publicAddress)}
                          aria-label={`Copy public address for ${w.label}`}
                          className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                        >
                          {copiedId === w.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium capitalize ${
                          w.status === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {w.status === 'active' ? `${w.allocationPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(w.totalReceivedUsd, unit)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      {confirmDeleteId === w.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteWallet(w.id);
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
                          <button
                            type="button"
                            onClick={() =>
                              onToggleStatus(w.id, w.status === 'active' ? 'paused' : 'active')
                            }
                            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            {w.status === 'active' ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(w)}
                            aria-label={`Edit ${w.label}`}
                            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(w.id)}
                            aria-label={`Delete ${w.label}`}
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

      {/* Add / Edit Wallet Vault Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2
                id="wallet-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {editing ? 'Edit wallet vault' : 'Add wallet vault'}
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
                  Vault label
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.WALLET_LABEL_MAX}
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="e.g. Cold Treasury Vault"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Network / payout rail
                  </label>
                  <select
                    value={form.network}
                    onChange={(e) => setForm({ ...form, network: e.target.value as WalletNetwork })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(NETWORK_META) as WalletNetwork[]).map((key) => (
                      <option key={key} value={key}>
                        {NETWORK_META[key].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Allocation split (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={form.allocationPct}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        allocationPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Public receive address (never a private key)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={BLUEPRINT_LIMITS.WALLET_ADDR_MAX}
                  value={form.publicAddress}
                  onChange={(e) => setForm({ ...form, publicAddress: e.target.value })}
                  placeholder={NETWORK_META[form.network].placeholder}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                {liveAddressCheck && !liveAddressCheck.valid ? (
                  <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {liveAddressCheck.error}
                  </p>
                ) : liveAddressCheck?.valid ? (
                  <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    Public address format verified (no secret-key pattern detected).
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    Accepts public wallet addresses, Lightning handles, or masked ACH labels.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPrimary}
                    onChange={(e) => setForm({ ...form, isPrimary: e.target.checked })}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  Primary fallback &amp; rounding vault
                </label>

                <select
                  aria-label="Vault status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as WalletStatus })}
                  className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                </select>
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
                  disabled={saving || (liveAddressCheck !== null && !liveAddressCheck.valid)}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {saving ? 'Saving…' : editing ? 'Save vault' : 'Add vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
