import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_ROUTING_CONFIG,
  roundCents,
  validatePublicAddress,
  type BandwidthSource,
  type PayoutSweep,
  type ProviderId,
  type RoutingConfig,
  type SourceStatus,
  type SweepStatus,
  type SweepTriggerType,
  type UserProfile,
  type WalletNetwork,
  type WalletStatus,
  type WalletVault,
} from '../types/relay';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateReferenceCode, type SweepPreview } from './routingEngine';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const displayName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Treasury Operator',
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
    );
    const payload = {
      ownerId: user.uid,
      displayName,
      hasSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ownerId: user.uid,
      displayName,
      hasSeeded: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Seeds a realistic sample portfolio in a SINGLE atomic writeBatch (strictly <= 10 new docs:
 * 1 routing config + 3 wallet vaults + 4 bandwidth sources + 2 historical simulated sweeps)
 * and marks `users/{uid}.hasSeeded = true`.
 */
export async function seedSamplePortfolio(uid: string): Promise<void> {
  const basePath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const userRef = doc(db, 'users', uid);
    batch.update(userRef, {
      hasSeeded: true,
      updatedAt: now,
    });

    // 3 Destination Wallet Vaults (public receive addresses only — illustrative placeholders)
    const wColdRef = doc(db, 'users', uid, 'wallets', 'vault_cold_treasury');
    const wOpsRef = doc(db, 'users', uid, 'wallets', 'vault_ops_usdc');
    const wLnRef = doc(db, 'users', uid, 'wallets', 'vault_btc_reserve');

    const coldAddr = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
    const opsAddr = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
    const lnAddr = 'reserve@relayvault-demo.example';

    batch.set(wColdRef, {
      ownerId: uid,
      label: 'Cold Treasury Vault',
      network: 'base_usdc' as WalletNetwork,
      publicAddress: coldAddr,
      allocationPct: 60,
      isPrimary: true,
      status: 'active' as WalletStatus,
      totalReceivedUsd: 268.42,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(wOpsRef, {
      ownerId: uid,
      label: 'Operating Liquidity',
      network: 'solana_usdc' as WalletNetwork,
      publicAddress: opsAddr,
      allocationPct: 30,
      isPrimary: false,
      status: 'active' as WalletStatus,
      totalReceivedUsd: 134.21,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(wLnRef, {
      ownerId: uid,
      label: 'Lightning Reserve',
      network: 'bitcoin_ln' as WalletNetwork,
      publicAddress: lnAddr,
      allocationPct: 10,
      isPrimary: false,
      status: 'active' as WalletStatus,
      totalReceivedUsd: 44.74,
      createdAt: now,
      updatedAt: now,
    });

    // 1 Routing Configuration singleton
    const routingRef = doc(db, 'users', uid, 'settings', 'routing');
    batch.set(routingRef, {
      ownerId: uid,
      ...DEFAULT_ROUTING_CONFIG,
      minThresholdUsd: 25,
      estimatedFeePct: 0.25,
      maxFeePct: 1.5,
      slaPriorityWalletId: 'vault_cold_treasury',
      createdAt: now,
      updatedAt: now,
    });

    // 4 Bandwidth Reward Sources
    const s1 = doc(db, 'users', uid, 'sources', 'src_home_fiber');
    const s2 = doc(db, 'users', uid, 'sources', 'src_studio_gig');
    const s3 = doc(db, 'users', uid, 'sources', 'src_edge_peer');
    const s4 = doc(db, 'users', uid, 'sources', 'src_isp_rebate');

    batch.set(s1, {
      ownerId: uid,
      name: 'Home Fiber Relay',
      provider: 'grass' as ProviderId,
      region: 'US-West (Oregon)',
      status: 'active' as SourceStatus,
      capacityMbps: 940,
      sharedGb: 142.8,
      ratePerGbUsd: 0.14,
      unclaimedUsd: 19.99,
      lifetimeCapturedUsd: 184.6,
      endpointRef: 'node-pdx-01.local',
      lastSweepAt: null,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(s2, {
      ownerId: uid,
      name: 'Studio Gigabit Pool',
      provider: 'mystnodes' as ProviderId,
      region: 'US-East (Virginia)',
      status: 'active' as SourceStatus,
      capacityMbps: 1200,
      sharedGb: 98.4,
      ratePerGbUsd: 0.18,
      unclaimedUsd: 17.71,
      lifetimeCapturedUsd: 146.25,
      endpointRef: 'myst-iad-04',
      lastSweepAt: null,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(s3, {
      ownerId: uid,
      name: 'Residential Proxy Node',
      provider: 'honeygain' as ProviderId,
      region: 'EU-Central (Frankfurt)',
      status: 'active' as SourceStatus,
      capacityMbps: 320,
      sharedGb: 64.5,
      ratePerGbUsd: 0.1,
      unclaimedUsd: 6.45,
      lifetimeCapturedUsd: 54.52,
      endpointRef: 'hg-fra-backup',
      lastSweepAt: null,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(s4, {
      ownerId: uid,
      name: 'Fiber Uptime SLA Credit',
      provider: 'isp_sla' as ProviderId,
      region: 'US-West (Oregon)',
      status: 'active' as SourceStatus,
      capacityMbps: 1000,
      sharedGb: 48.0,
      ratePerGbUsd: 0.25,
      unclaimedUsd: 12.0,
      lifetimeCapturedUsd: 62.0,
      endpointRef: 'SLA-2026-Q4-8841',
      lastSweepAt: null,
      createdAt: now,
      updatedAt: now,
    });

    // 2 Initial Historical Simulated Sweeps
    const sw1 = doc(db, 'users', uid, 'sweeps', 'sweep_seed_01');
    const sw2 = doc(db, 'users', uid, 'sweeps', 'sweep_seed_02');

    batch.set(sw1, {
      ownerId: uid,
      referenceCode: 'SIM-RV-20261201-K7M4',
      triggerType: 'auto_threshold' as SweepTriggerType,
      status: 'settled' as SweepStatus,
      grossUsd: 48.6,
      feeUsd: 0.12,
      netUsd: 48.48,
      sourceCount: 3,
      sourceSummary: 'Home Fiber Relay, Studio Gigabit Pool, Residential Proxy Node',
      primaryWalletId: 'vault_cold_treasury',
      primaryWalletLabel: 'Cold Treasury Vault',
      allocations: [
        {
          walletId: 'vault_cold_treasury',
          walletLabel: 'Cold Treasury Vault',
          network: 'base_usdc',
          publicAddress: coldAddr,
          pct: 60,
          amountUsd: 29.09,
        },
        {
          walletId: 'vault_ops_usdc',
          walletLabel: 'Operating Liquidity',
          network: 'solana_usdc',
          publicAddress: opsAddr,
          pct: 30,
          amountUsd: 14.54,
        },
        {
          walletId: 'vault_btc_reserve',
          walletLabel: 'Lightning Reserve',
          network: 'bitcoin_ln',
          publicAddress: lnAddr,
          pct: 10,
          amountUsd: 4.85,
        },
      ],
      isSimulated: true,
      note: 'Sample threshold sweep — simulated ledger entry.',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(sw2, {
      ownerId: uid,
      referenceCode: 'SIM-RV-20261205-P2Q9',
      triggerType: 'scheduled' as SweepTriggerType,
      status: 'settled' as SweepStatus,
      grossUsd: 36.2,
      feeUsd: 0.09,
      netUsd: 36.11,
      sourceCount: 2,
      sourceSummary: 'Home Fiber Relay, Fiber Uptime SLA Credit',
      primaryWalletId: 'vault_cold_treasury',
      primaryWalletLabel: 'Cold Treasury Vault',
      allocations: [
        {
          walletId: 'vault_cold_treasury',
          walletLabel: 'Cold Treasury Vault',
          network: 'base_usdc',
          publicAddress: coldAddr,
          pct: 72.1,
          amountUsd: 26.03,
        },
        {
          walletId: 'vault_ops_usdc',
          walletLabel: 'Operating Liquidity',
          network: 'solana_usdc',
          publicAddress: opsAddr,
          pct: 20.9,
          amountUsd: 7.56,
        },
        {
          walletId: 'vault_btc_reserve',
          walletLabel: 'Lightning Reserve',
          network: 'bitcoin_ln',
          publicAddress: lnAddr,
          pct: 7,
          amountUsd: 2.52,
        },
      ],
      isSimulated: true,
      note: 'ISP SLA rebate routed to priority Cold Treasury Vault.',
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export interface SourceInput {
  name: string;
  provider: ProviderId;
  region: string;
  status: SourceStatus;
  capacityMbps: number;
  sharedGb: number;
  ratePerGbUsd: number;
  unclaimedUsd: number;
  endpointRef?: string;
}

export async function createSource(uid: string, input: SourceInput): Promise<void> {
  const colPath = `users/${uid}/sources`;
  const ref = doc(collection(db, 'users', uid, 'sources'));
  const name = clampString(input.name, BLUEPRINT_LIMITS.SOURCE_NAME_MAX);
  const region = clampString(input.region || 'Global', BLUEPRINT_LIMITS.SOURCE_REGION_MAX);
  if (!name) throw new Error('Source name is required.');

  try {
    await setDoc(ref, {
      ownerId: uid,
      name,
      provider: input.provider,
      region,
      status: input.status,
      capacityMbps: roundCents(clampNumber(input.capacityMbps, 0, BLUEPRINT_LIMITS.CAPACITY_MAX)),
      sharedGb: roundCents(clampNumber(input.sharedGb, 0, BLUEPRINT_LIMITS.SHARED_GB_MAX)),
      ratePerGbUsd: Math.round(clampNumber(input.ratePerGbUsd, 0, BLUEPRINT_LIMITS.RATE_MAX) * 1000) / 1000,
      unclaimedUsd: roundCents(clampNumber(input.unclaimedUsd, 0, BLUEPRINT_LIMITS.AMOUNT_MAX)),
      lifetimeCapturedUsd: 0,
      endpointRef: clampString(input.endpointRef ?? '', BLUEPRINT_LIMITS.SOURCE_ENDPOINT_MAX),
      lastSweepAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function updateSource(uid: string, sourceId: string, input: SourceInput): Promise<void> {
  const path = `users/${uid}/sources/${sourceId}`;
  const name = clampString(input.name, BLUEPRINT_LIMITS.SOURCE_NAME_MAX);
  const region = clampString(input.region || 'Global', BLUEPRINT_LIMITS.SOURCE_REGION_MAX);
  if (!name) throw new Error('Source name is required.');

  try {
    await updateDoc(doc(db, 'users', uid, 'sources', sourceId), {
      name,
      provider: input.provider,
      region,
      status: input.status,
      capacityMbps: roundCents(clampNumber(input.capacityMbps, 0, BLUEPRINT_LIMITS.CAPACITY_MAX)),
      sharedGb: roundCents(clampNumber(input.sharedGb, 0, BLUEPRINT_LIMITS.SHARED_GB_MAX)),
      ratePerGbUsd: Math.round(clampNumber(input.ratePerGbUsd, 0, BLUEPRINT_LIMITS.RATE_MAX) * 1000) / 1000,
      unclaimedUsd: roundCents(clampNumber(input.unclaimedUsd, 0, BLUEPRINT_LIMITS.AMOUNT_MAX)),
      endpointRef: clampString(input.endpointRef ?? '', BLUEPRINT_LIMITS.SOURCE_ENDPOINT_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSourceStatus(
  uid: string,
  sourceId: string,
  nextStatus: SourceStatus,
): Promise<void> {
  const path = `users/${uid}/sources/${sourceId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sources', sourceId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSource(uid: string, sourceId: string): Promise<void> {
  const path = `users/${uid}/sources/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sources', sourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Simulates a bandwidth accrual scan across active sources in a single batch write.
 * Triggered explicitly by user action (never background polling Firestore).
 */
export async function simulateBandwidthAccrual(
  uid: string,
  activeSources: BandwidthSource[],
): Promise<{ addedGb: number; addedUsd: number; updatedCount: number }> {
  const path = `users/${uid}/sources`;
  if (activeSources.length === 0) {
    return { addedGb: 0, addedUsd: 0, updatedCount: 0 };
  }

  let totalAddedGb = 0;
  let totalAddedUsd = 0;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const src of activeSources.slice(0, 25)) {
    // Realistic slice proportional to node capacity
    const baseGb = Math.max(4.5, (src.capacityMbps / 100) * (1.8 + Math.random() * 1.4));
    const deltaGb = roundCents(baseGb);
    const deltaUsd = roundCents(Math.max(0.45, deltaGb * Math.max(0.05, src.ratePerGbUsd)));

    const nextGb = roundCents(clampNumber(src.sharedGb + deltaGb, 0, BLUEPRINT_LIMITS.SHARED_GB_MAX));
    const nextUnclaimed = roundCents(
      clampNumber(src.unclaimedUsd + deltaUsd, 0, BLUEPRINT_LIMITS.AMOUNT_MAX),
    );

    totalAddedGb = roundCents(totalAddedGb + deltaGb);
    totalAddedUsd = roundCents(totalAddedUsd + deltaUsd);

    batch.update(doc(db, 'users', uid, 'sources', src.id), {
      sharedGb: nextGb,
      unclaimedUsd: nextUnclaimed,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    return {
      addedGb: totalAddedGb,
      addedUsd: totalAddedUsd,
      updatedCount: Math.min(activeSources.length, 25),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface WalletInput {
  label: string;
  network: WalletNetwork;
  publicAddress: string;
  allocationPct: number;
  isPrimary: boolean;
  status: WalletStatus;
}

export async function createWallet(
  uid: string,
  input: WalletInput,
  existingWallets: WalletVault[],
): Promise<void> {
  const colPath = `users/${uid}/wallets`;
  const label = clampString(input.label, BLUEPRINT_LIMITS.WALLET_LABEL_MAX);
  if (!label) throw new Error('Wallet label is required.');

  const addrCheck = validatePublicAddress(input.publicAddress);
  if (!addrCheck.valid) throw new Error(addrCheck.error);

  const shouldBePrimary = input.isPrimary || existingWallets.length === 0;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (shouldBePrimary) {
    for (const w of existingWallets) {
      if (w.isPrimary) {
        batch.update(doc(db, 'users', uid, 'wallets', w.id), {
          isPrimary: false,
          updatedAt: now,
        });
      }
    }
  }

  const ref = doc(collection(db, 'users', uid, 'wallets'));
  batch.set(ref, {
    ownerId: uid,
    label,
    network: input.network,
    publicAddress: input.publicAddress.trim(),
    allocationPct: roundCents(clampNumber(input.allocationPct, 0, 100)),
    isPrimary: shouldBePrimary,
    status: input.status,
    totalReceivedUsd: 0,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function updateWallet(
  uid: string,
  walletId: string,
  input: WalletInput,
  existingWallets: WalletVault[],
): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  const label = clampString(input.label, BLUEPRINT_LIMITS.WALLET_LABEL_MAX);
  if (!label) throw new Error('Wallet label is required.');

  const addrCheck = validatePublicAddress(input.publicAddress);
  if (!addrCheck.valid) throw new Error(addrCheck.error);

  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (input.isPrimary) {
    for (const w of existingWallets) {
      if (w.id !== walletId && w.isPrimary) {
        batch.update(doc(db, 'users', uid, 'wallets', w.id), {
          isPrimary: false,
          updatedAt: now,
        });
      }
    }
  }

  batch.update(doc(db, 'users', uid, 'wallets', walletId), {
    label,
    network: input.network,
    publicAddress: input.publicAddress.trim(),
    allocationPct: roundCents(clampNumber(input.allocationPct, 0, 100)),
    isPrimary: input.isPrimary,
    status: input.status,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rebalanceWalletAllocations(
  uid: string,
  updates: Array<{ id: string; allocationPct: number }>,
): Promise<void> {
  const path = `users/${uid}/wallets`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const item of updates) {
    batch.update(doc(db, 'users', uid, 'wallets', item.id), {
      allocationPct: roundCents(clampNumber(item.allocationPct, 0, 100)),
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleWalletStatus(
  uid: string,
  walletId: string,
  status: WalletStatus,
): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'wallets', walletId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWallet(uid: string, walletId: string): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wallets', walletId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRoutingConfig(
  uid: string,
  config: Omit<RoutingConfig, 'ownerId' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean,
): Promise<void> {
  const path = `users/${uid}/settings/routing`;
  const ref = doc(db, 'users', uid, 'settings', 'routing');
  const clean = {
    autoRouteEnabled: Boolean(config.autoRouteEnabled),
    minThresholdUsd: roundCents(
      clampNumber(config.minThresholdUsd, BLUEPRINT_LIMITS.THRESHOLD_MIN, BLUEPRINT_LIMITS.THRESHOLD_MAX),
    ),
    cadence: config.cadence,
    maxFeePct: roundCents(clampNumber(config.maxFeePct, 0, BLUEPRINT_LIMITS.FEE_MAX_PCT)),
    estimatedFeePct: roundCents(clampNumber(config.estimatedFeePct, 0, BLUEPRINT_LIMITS.FEE_MAX_PCT)),
    consolidateSmallBalances: Boolean(config.consolidateSmallBalances),
    slaPriorityWalletId: clampString(config.slaPriorityWalletId ?? '', BLUEPRINT_LIMITS.ID_MAX),
    currencyDisplay: config.currencyDisplay,
  };

  try {
    if (existsAlready) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

/**
 * Atomically executes a simulated unclaimed bandwidth capture & payout sweep:
 * - Zeroes swept sources' `unclaimedUsd`, increments `lifetimeCapturedUsd`, stamps `lastSweepAt`
 * - If status is 'settled', credits each receiving wallet's `totalReceivedUsd`
 * - Creates an auditable `PayoutSweep` receipt (`isSimulated: true`)
 */
export async function executeCaptureSweep(
  uid: string,
  preview: SweepPreview,
  wallets: WalletVault[],
  options: {
    triggerType: SweepTriggerType;
    status: 'settled' | 'queued';
    note?: string;
  },
): Promise<{ referenceCode: string; netUsd: number; status: 'settled' | 'queued' }> {
  if (!preview.canExecute || !preview.primaryWallet) {
    throw new Error(preview.blockReason || 'Sweep cannot be executed.');
  }

  const path = `users/${uid}/sweeps`;
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const referenceCode = generateReferenceCode();

  // 1. Update every swept bandwidth source
  for (const src of preview.eligibleSources) {
    const nextLifetime = roundCents(
      clampNumber(src.lifetimeCapturedUsd + src.unclaimedUsd, 0, BLUEPRINT_LIMITS.LIFETIME_MAX),
    );
    batch.update(doc(db, 'users', uid, 'sources', src.id), {
      unclaimedUsd: 0,
      lifetimeCapturedUsd: nextLifetime,
      lastSweepAt: now,
      updatedAt: now,
    });
  }

  // 2. Credit destination wallets if settling immediately
  if (options.status === 'settled') {
    const walletMap = new Map(wallets.map((w) => [w.id, w]));
    for (const alloc of preview.allocations) {
      const target = walletMap.get(alloc.walletId);
      if (!target || alloc.amountUsd <= 0) continue;
      const nextTotal = roundCents(
        clampNumber(target.totalReceivedUsd + alloc.amountUsd, 0, BLUEPRINT_LIMITS.LIFETIME_MAX),
      );
      batch.update(doc(db, 'users', uid, 'wallets', target.id), {
        totalReceivedUsd: nextTotal,
        updatedAt: now,
      });
    }
  }

  // 3. Create immutable audit ledger receipt
  const sourceSummary = clampString(
    preview.eligibleSources.map((s) => s.name).join(', '),
    BLUEPRINT_LIMITS.SWEEP_SUMMARY_MAX,
  );
  const sweepRef = doc(collection(db, 'users', uid, 'sweeps'));
  batch.set(sweepRef, {
    ownerId: uid,
    referenceCode,
    triggerType: options.triggerType,
    status: options.status,
    grossUsd: preview.grossUsd,
    feeUsd: preview.feeUsd,
    netUsd: preview.netUsd,
    sourceCount: Math.min(100, preview.eligibleSources.length),
    sourceSummary,
    primaryWalletId: preview.primaryWallet.id,
    primaryWalletLabel: clampString(preview.primaryWallet.label, 80),
    allocations: preview.allocations.slice(0, BLUEPRINT_LIMITS.SWEEP_ALLOCATIONS_MAX),
    isSimulated: true,
    note: clampString(options.note ?? '', BLUEPRINT_LIMITS.SWEEP_NOTE_MAX),
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { referenceCode, netUsd: preview.netUsd, status: options.status };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/** Transitions a queued sweep to its immutable terminal state ('settled' or 'cancelled'). */
export async function finalizeQueuedSweep(
  uid: string,
  sweep: PayoutSweep,
  wallets: WalletVault[],
  targetStatus: 'settled' | 'cancelled',
  note?: string,
): Promise<void> {
  if (sweep.status !== 'queued') {
    throw new Error('Only queued sweeps can be updated.');
  }
  const path = `users/${uid}/sweeps/${sweep.id}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (targetStatus === 'settled') {
    const walletMap = new Map(wallets.map((w) => [w.id, w]));
    for (const alloc of sweep.allocations) {
      const target = walletMap.get(alloc.walletId);
      if (!target || alloc.amountUsd <= 0) continue;
      batch.update(doc(db, 'users', uid, 'wallets', target.id), {
        totalReceivedUsd: roundCents(
          clampNumber(target.totalReceivedUsd + alloc.amountUsd, 0, BLUEPRINT_LIMITS.LIFETIME_MAX),
        ),
        updatedAt: now,
      });
    }
  }

  batch.update(doc(db, 'users', uid, 'sweeps', sweep.id), {
    status: targetStatus,
    note: clampString(
      note ??
        (targetStatus === 'settled'
          ? 'Queued sweep released and settled (simulated).'
          : 'Queued sweep cancelled prior to settlement.'),
      BLUEPRINT_LIMITS.SWEEP_NOTE_MAX,
    ),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
