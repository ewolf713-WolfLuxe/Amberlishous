import { formatTimestamp, NETWORK_META, TRIGGER_LABELS, type PayoutSweep } from '../types/relay';

/** Neutralize spreadsheet formula prefixes (CSV injection defense). */
function escapeCsvCell(value: string | number | boolean): string {
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSweepsToCsv(sweeps: PayoutSweep[]): void {
  const headers = [
    'Reference Code',
    'Timestamp',
    'Mode',
    'Status',
    'Trigger',
    'Sources Swept',
    'Source Summary',
    'Gross USD',
    'Estimated Fee USD',
    'Net Routed USD',
    'Primary Destination',
    'Allocation Breakdown',
    'Note',
  ];

  const rows = sweeps.map((sw) => {
    const splitSummary = sw.allocations
      .map(
        (a) =>
          `${a.walletLabel} (${NETWORK_META[a.network]?.shortLabel ?? a.network}): $${a.amountUsd.toFixed(2)} [${a.pct.toFixed(1)}%] -> ${a.publicAddress}`,
      )
      .join(' | ');

    return [
      sw.referenceCode,
      formatTimestamp(sw.createdAt),
      'SIMULATED',
      sw.status.toUpperCase(),
      TRIGGER_LABELS[sw.triggerType] ?? sw.triggerType,
      sw.sourceCount,
      sw.sourceSummary,
      sw.grossUsd.toFixed(2),
      sw.feeUsd.toFixed(2),
      sw.netUsd.toFixed(2),
      sw.primaryWalletLabel,
      splitSummary,
      sw.note ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerBrowserDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `relayvault-payout-ledger-${dateTag}.csv`,
  );
}

export function exportSweepsToJson(sweeps: PayoutSweep[]): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    application: 'RelayVault',
    simulationNotice:
      'All records represent simulated bandwidth-reward captures and payout routing logs. No live bank or on-chain transactions were executed.',
    recordCount: sweeps.length,
    sweeps: sweeps.map((sw) => ({
      referenceCode: sw.referenceCode,
      timestamp:
        sw.createdAt && typeof sw.createdAt.toDate === 'function'
          ? sw.createdAt.toDate().toISOString()
          : null,
      isSimulated: sw.isSimulated,
      status: sw.status,
      triggerType: sw.triggerType,
      sourceCount: sw.sourceCount,
      sourceSummary: sw.sourceSummary,
      grossUsd: sw.grossUsd,
      feeUsd: sw.feeUsd,
      netUsd: sw.netUsd,
      primaryWalletLabel: sw.primaryWalletLabel,
      allocations: sw.allocations,
      note: sw.note ?? '',
    })),
  };
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerBrowserDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' }),
    `relayvault-payout-ledger-${dateTag}.json`,
  );
}
