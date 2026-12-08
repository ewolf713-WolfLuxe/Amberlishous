import type { Timestamp } from 'firebase/firestore';

export type ProviderId =
  | 'grass'
  | 'honeygain'
  | 'mystnodes'
  | 'packetstream'
  | 'isp_sla'
  | 'custom';

export type SourceStatus = 'active' | 'paused' | 'archived';

export type WalletNetwork =
  | 'base_usdc'
  | 'ethereum_usdc'
  | 'solana_usdc'
  | 'polygon_usdc'
  | 'bitcoin_ln'
  | 'bank_ach_ref';

export type WalletStatus = 'active' | 'paused';

export type RoutingCadence = 'threshold' | 'daily' | 'weekly' | 'manual';

export type CurrencyDisplay = 'USD' | 'USDC';

export type SweepTriggerType =
  | 'auto_threshold'
  | 'manual_sweep'
  | 'single_source'
  | 'scheduled';

export type SweepStatus = 'settled' | 'queued' | 'cancelled';

export type NavSection = 'overview' | 'sources' | 'wallets' | 'routing' | 'ledger';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  hasSeeded: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BandwidthSource {
  id: string;
  ownerId: string;
  name: string;
  provider: ProviderId;
  region: string;
  status: SourceStatus;
  capacityMbps: number;
  sharedGb: number;
  ratePerGbUsd: number;
  unclaimedUsd: number;
  lifetimeCapturedUsd: number;
  endpointRef?: string;
  lastSweepAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WalletVault {
  id: string;
  ownerId: string;
  label: string;
  network: WalletNetwork;
  publicAddress: string;
  allocationPct: number;
  isPrimary: boolean;
  status: WalletStatus;
  totalReceivedUsd: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RoutingConfig {
  ownerId: string;
  autoRouteEnabled: boolean;
  minThresholdUsd: number;
  cadence: RoutingCadence;
  maxFeePct: number;
  estimatedFeePct: number;
  consolidateSmallBalances: boolean;
  slaPriorityWalletId?: string;
  currencyDisplay: CurrencyDisplay;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SweepAllocationItem {
  walletId: string;
  walletLabel: string;
  network: WalletNetwork;
  publicAddress: string;
  pct: number;
  amountUsd: number;
}

export interface PayoutSweep {
  id: string;
  ownerId: string;
  referenceCode: string;
  triggerType: SweepTriggerType;
  status: SweepStatus;
  grossUsd: number;
  feeUsd: number;
  netUsd: number;
  sourceCount: number;
  sourceSummary: string;
  primaryWalletId: string;
  primaryWalletLabel: string;
  allocations: SweepAllocationItem[];
  isSimulated: true;
  note?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// Verbatim limits & regexes synchronized with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 80,
  SOURCE_NAME_MAX: 80,
  SOURCE_REGION_MAX: 48,
  SOURCE_ENDPOINT_MAX: 120,
  WALLET_LABEL_MAX: 60,
  WALLET_ADDR_MIN: 6,
  WALLET_ADDR_MAX: 128,
  WALLET_ADDR_PATTERN: /^[a-zA-Z0-9._:@-]+$/,
  SWEEP_REF_PATTERN: /^SIM-RV-[A-Z0-9-]+$/,
  SWEEP_SUMMARY_MAX: 240,
  SWEEP_NOTE_MAX: 200,
  SWEEP_ALLOCATIONS_MAX: 10,
  CAPACITY_MAX: 100000,
  SHARED_GB_MAX: 10000000,
  RATE_MAX: 100,
  AMOUNT_MAX: 10000000,
  LIFETIME_MAX: 100000000,
  THRESHOLD_MIN: 1,
  THRESHOLD_MAX: 100000,
  FEE_MAX_PCT: 15,
} as const;

export const PROVIDER_META: Record<
  ProviderId,
  { label: string; category: string; defaultRate: number }
> = {
  grass: { label: 'Grass Relay', category: 'DePIN Epoch Pool', defaultRate: 0.14 },
  honeygain: { label: 'Honeygain', category: 'Residential Bandwidth', defaultRate: 0.10 },
  mystnodes: { label: 'Mysterium Node', category: 'Decentralized VPN', defaultRate: 0.18 },
  packetstream: { label: 'PacketStream', category: 'Peer Proxy Pool', defaultRate: 0.10 },
  isp_sla: { label: 'ISP SLA Credit', category: 'Outage / Unused Rebate', defaultRate: 0.25 },
  custom: { label: 'Custom Pool', category: 'Manual Credit Source', defaultRate: 0.12 },
};

export const NETWORK_META: Record<
  WalletNetwork,
  { label: string; shortLabel: string; placeholder: string; typicalFeePct: number }
> = {
  base_usdc: {
    label: 'Base (USDC)',
    shortLabel: 'Base USDC',
    placeholder: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    typicalFeePct: 0.2,
  },
  ethereum_usdc: {
    label: 'Ethereum (USDC)',
    shortLabel: 'ETH USDC',
    placeholder: '0x4B20993Bc481177ec7E8f571ceCaE8A9e22C02db',
    typicalFeePct: 1.4,
  },
  solana_usdc: {
    label: 'Solana (USDC)',
    shortLabel: 'SOL USDC',
    placeholder: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    typicalFeePct: 0.1,
  },
  polygon_usdc: {
    label: 'Polygon (USDC)',
    shortLabel: 'POL USDC',
    placeholder: '0xAb8483F64d9C6d1EcF9b849Ae677dD3315835cb2',
    typicalFeePct: 0.15,
  },
  bitcoin_ln: {
    label: 'Bitcoin Lightning',
    shortLabel: 'BTC Lightning',
    placeholder: 'treasury@ln-address.example',
    typicalFeePct: 0.25,
  },
  bank_ach_ref: {
    label: 'Treasury ACH Ref',
    shortLabel: 'ACH Ref',
    placeholder: 'ACH-TREASURY-XXXX4821',
    typicalFeePct: 0.0,
  },
};

export const CADENCE_LABELS: Record<RoutingCadence, string> = {
  threshold: 'Threshold-triggered',
  daily: 'Daily sweep check',
  weekly: 'Weekly consolidation',
  manual: 'Manual only',
};

export const TRIGGER_LABELS: Record<SweepTriggerType, string> = {
  auto_threshold: 'Auto Threshold',
  manual_sweep: 'Manual Sweep',
  single_source: 'Single Source',
  scheduled: 'Scheduled Check',
};

export const DEFAULT_ROUTING_CONFIG: Omit<RoutingConfig, 'ownerId'> = {
  autoRouteEnabled: true,
  minThresholdUsd: 25,
  cadence: 'threshold',
  maxFeePct: 1.5,
  estimatedFeePct: 0.35,
  consolidateSmallBalances: true,
  slaPriorityWalletId: '',
  currencyDisplay: 'USD',
};

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number, unit: CurrencyDisplay = 'USD'): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return unit === 'USDC' ? `${formatted} USDC` : `$${formatted}`;
}

export function formatCompactNumber(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}

export function maskAddress(addr: string): string {
  if (!addr) return '';
  if (addr.includes('@') || addr.startsWith('ACH-')) {
    return addr.length > 26 ? `${addr.slice(0, 14)}…${addr.slice(-8)}` : addr;
  }
  if (addr.length <= 16) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(ts?: Timestamp | null): string {
  if (!ts) return 'Today';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * Validates that a wallet destination is a safe public address/reference
 * and explicitly blocks accidental pasting of recovery seed phrases or private keys.
 */
export function validatePublicAddress(raw: string): { valid: boolean; error?: string } {
  const trimmed = raw.trim();
  if (trimmed.length < BLUEPRINT_LIMITS.WALLET_ADDR_MIN) {
    return { valid: false, error: 'Address must be at least 6 characters.' };
  }
  if (trimmed.length > BLUEPRINT_LIMITS.WALLET_ADDR_MAX) {
    return { valid: false, error: 'Address cannot exceed 128 characters.' };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: 'Spaces are blocked for safety. Never paste a seed phrase or recovery words.',
    };
  }
  // Block likely EVM / raw 32-byte hex private keys (64 hex chars or 0x + 64 hex chars)
  if (/^(0x)?[a-fA-F0-9]{64}$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Looks like a 64-character private key. Enter a public receive address only.',
    };
  }
  // Block likely Bitcoin WIF private keys or extended private keys
  if (/^(xprv|yprv|zprv|tprv)[a-zA-Z0-9]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Extended private keys (xprv/zprv) are blocked. Use a public receive address.',
    };
  }
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Looks like a WIF private key. Enter a public receive address only.',
    };
  }
  if (!BLUEPRINT_LIMITS.WALLET_ADDR_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'Only letters, numbers, and . _ : @ - characters are allowed.',
    };
  }
  return { valid: true };
}
