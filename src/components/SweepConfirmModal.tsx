import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { SweepPreview } from '../lib/routingEngine';
import {
  BLUEPRINT_LIMITS,
  formatMoney,
  maskAddress,
  NETWORK_META,
  type CurrencyDisplay,
} from '../types/relay';

interface SweepConfirmModalProps {
  preview: SweepPreview;
  unit: CurrencyDisplay;
  isSingleSource: boolean;
  onClose: () => void;
  onConfirm: (status: 'settled' | 'queued', note: string) => Promise<void>;
}

export function SweepConfirmModal({
  preview,
  unit,
  isSingleSource,
  onClose,
  onConfirm,
}: SweepConfirmModalProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState<'settled' | 'queued' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAction = async (status: 'settled' | 'queued') => {
    setError(null);
    setSubmitting(status);
    try {
      await onConfirm(status, note.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute sweep.');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sweep-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="sweep-modal-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {isSingleSource ? 'Capture & route source balance' : 'Capture & route unclaimed pool'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Simulated atomic sweep recorded to your immutable Firestore ledger
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!preview.withinFeeCeiling && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                The estimated fee ({preview.feePct.toFixed(2)}%) exceeds your configured ceiling.
                You can queue this sweep for later release or settle immediately.
              </span>
            </div>
          )}

          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-2 flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Sources included</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {preview.eligibleSources.length}
              </dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Gross unclaimed</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatMoney(preview.grossUsd, unit)}
              </dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">
                Estimated fee ({preview.feePct.toFixed(2)}%)
              </dt>
              <dd className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                −{formatMoney(preview.feeUsd, unit)}
              </dd>
            </div>
            <div className="py-2 flex justify-between font-semibold">
              <dt className="text-slate-900 dark:text-slate-100">Net payout routed</dt>
              <dd className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {formatMoney(preview.netUsd, unit)}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Destination split ({preview.allocations.length} vault
              {preview.allocations.length === 1 ? '' : 's'})
            </p>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800 max-h-44 overflow-y-auto">
              {preview.allocations.map((alloc) => (
                <li
                  key={alloc.walletId}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {alloc.walletLabel}
                    </span>
                    <span className="text-slate-400" aria-hidden="true"> · </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {NETWORK_META[alloc.network]?.shortLabel} · {maskAddress(alloc.publicAddress)}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 shrink-0">
                    {formatMoney(alloc.amountUsd, unit)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Optional ledger note
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.SWEEP_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Monthly bandwidth pool sweep"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting !== null}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview.canExecute || submitting !== null}
            onClick={() => handleAction('queued')}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {submitting === 'queued' ? 'Queueing…' : 'Queue for review'}
          </button>
          <button
            type="button"
            disabled={!preview.canExecute || submitting !== null}
            onClick={() => handleAction('settled')}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {submitting === 'settled' ? 'Routing…' : 'Settle simulated sweep'}
          </button>
        </div>
      </div>
    </div>
  );
}
