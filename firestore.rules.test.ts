/**
 * RelayVault Phase 0 Security Rules Test Matrix ("Dirty Dozen" Payloads)
 *
 * Documents the 12 adversarial cases verified against firestore.rules.
 * Each case maps 1:1 to security_spec.md and MUST return PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string | null; emailVerified: boolean };
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  blockingRule: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read of Wallet Vault',
    operation: 'get',
    path: '/users/alice/wallets/w1',
    actor: { uid: null, emailVerified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'isOwner(userId) requires request.auth != null',
  },
  {
    id: 2,
    name: 'Cross-User List Scraping on Sources',
    operation: 'list',
    path: '/users/alice/sources',
    actor: { uid: 'bob', emailVerified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'isOwner(userId) && existing().ownerId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Unverified Email Write Attempt',
    operation: 'create',
    path: '/users/alice/sources/s1',
    actor: { uid: 'alice', emailVerified: false },
    payload: { ownerId: 'alice', name: 'Node A' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'isVerifiedOwner requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Owner Identity Spoofing on Create',
    operation: 'create',
    path: '/users/alice/sources/s1',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'bob', name: 'Spoofed Node' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'data.ownerId == request.auth.uid && data.ownerId == userId',
  },
  {
    id: 5,
    name: 'Shadow / Ghost Field Injection (isAdmin)',
    operation: 'create',
    path: '/users/alice/wallets/w1',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', label: 'Vault', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'data.keys().hasOnly([...]) inside isValidWalletVault',
  },
  {
    id: 6,
    name: 'Path ID Poisoning (Oversized ID)',
    operation: 'create',
    path: `/users/alice/sources/${'a'.repeat(180)}`,
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', name: 'Oversized ID Node' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'isValidId(sourceId) enforces size <= 128 and regex ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 7,
    name: 'Mnemonic Seed Phrase Injection in Wallet Address',
    operation: 'create',
    path: '/users/alice/wallets/w1',
    actor: { uid: 'alice', emailVerified: true },
    payload: {
      ownerId: 'alice',
      publicAddress: 'abandon ability able about above absent absorb abstract absurd abuse access accident',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'data.publicAddress.matches("^[a-zA-Z0-9._:@\\\\-]+$") forbids whitespace',
  },
  {
    id: 8,
    name: 'Client Timestamp Forgery on Create',
    operation: 'create',
    path: '/users/alice/sources/s1',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'Immortal Field Mutation (createdAt / ownerId)',
    operation: 'update',
    path: '/users/alice/sources/s1',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'eve', createdAt: '2025-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt',
  },
  {
    id: 10,
    name: 'Terminal State Unlock on Settled Payout Sweep',
    operation: 'update',
    path: '/users/alice/sweeps/sw1',
    actor: { uid: 'alice', emailVerified: true },
    payload: { status: 'queued', netUsd: 999999 },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'existing().status == "queued" && affectedKeys().hasOnly(["status", "note", "updatedAt"])',
  },
  {
    id: 11,
    name: 'Orphaned Sweep Referencing Nonexistent Wallet',
    operation: 'create',
    path: '/users/alice/sweeps/sw2',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', primaryWalletId: 'missing_wallet_id' },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'existsAfter(/databases/$(database)/documents/users/$(userId)/wallets/$(incoming().primaryWalletId))',
  },
  {
    id: 12,
    name: 'Simulated Flag Spoofing & Unbounded Allocations Array',
    operation: 'create',
    path: '/users/alice/sweeps/sw3',
    actor: { uid: 'alice', emailVerified: true },
    payload: { ownerId: 'alice', isSimulated: false, allocations: new Array(15).fill({}) },
    expectedOutcome: 'PERMISSION_DENIED',
    blockingRule: 'data.isSimulated == true && data.allocations.size() <= 10',
  },
];
