# RelayVault Security Specification (Phase 0 TDD)

## 1. Data Invariants & Master Source of Truth

- **Master Gate**: `/users/{userId}` is the root master document for every private treasury workspace. Every subcollection (`/sources`, `/wallets`, `/settings`, `/sweeps`) requires `userId == request.auth.uid`, `data.ownerId == request.auth.uid`, and verification that the parent `/users/{userId}` document exists (`existsAfter` for atomic initial creation/seeding, `exists` for updates/reads).
- **Verified Identity**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
- **Zero PII Exposure**: User emails are never stored in Firestore collections or readable across accounts. All collections forbid cross-user `get` and `list`.
- **No Private Keys / Seed Phrases**: `WalletVault.publicAddress` enforces `^[a-zA-Z0-9._:@\-]+$` (no whitespace, preventing mnemonic seed phrases) and 6..128 character bounds.
- **Temporal Integrity**: `createdAt == request.time` on creation (immutable thereafter); `updatedAt == request.time` on both creation and update.
- **Terminal State Lock**: `PayoutSweep` documents in terminal states (`settled` or `cancelled`) cannot be updated or mutated via client SDK. Only `queued` sweeps may transition to `settled` or `cancelled`.
- **Honest Simulation Invariant**: `PayoutSweep.isSimulated` must strictly equal `true`, and `referenceCode` must match `^SIM-RV-[A-Z0-9\-]+$`.
- **Referential Integrity**: Creating a `PayoutSweep` verifies `existsAfter(/databases/$(database)/documents/users/$(userId)/wallets/$(incoming().primaryWalletId))`.
- **Bounded Collections & Arrays**: `PayoutSweep.allocations` is strictly bounded to `1..10` elements with validated map structure at index 0.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Condition | Expected Result |
|---|--------------|-------------|---------------------------------|-----------------|
| 1 | Unauthenticated Read | `/users/alice/wallets/w1` | `request.auth == null` | `PERMISSION_DENIED` |
| 2 | Cross-User List Scraping | `/users/alice/sources` | Signed in as `bob`, `list` query | `PERMISSION_DENIED` |
| 3 | Unverified Email Write | `/users/alice/sources/s1` | `auth.token.email_verified == false` | `PERMISSION_DENIED` |
| 4 | Owner Identity Spoofing | `/users/alice/sources/s1` | `ownerId: "bob"` while signed in as `alice` | `PERMISSION_DENIED` |
| 5 | Shadow / Ghost Field Injection | `/users/alice/wallets/w1` | Valid wallet + `isAdmin: true` | `PERMISSION_DENIED` |
| 6 | ID Poisoning (Oversized Path ID) | `/users/alice/sources/<200 chars>` | 200-char document ID or invalid `$` chars | `PERMISSION_DENIED` |
| 7 | Seed Phrase / Space Injection | `/users/alice/wallets/w1` | `publicAddress: "word1 word2 word3 ..."` | `PERMISSION_DENIED` |
| 8 | Client Timestamp Forgery | `/users/alice/sources/s1` | `createdAt: Timestamp(2020-01-01)` | `PERMISSION_DENIED` |
| 9 | Immortal Field Mutation | `/users/alice/sources/s1` | `update` altering `createdAt` or `ownerId` | `PERMISSION_DENIED` |
| 10 | Terminal State Unlock | `/users/alice/sweeps/sw1` | `update` on `settled` sweep setting `netUsd: 99999` | `PERMISSION_DENIED` |
| 11 | Orphaned Sweep Reference | `/users/alice/sweeps/sw2` | `primaryWalletId: "nonexistent_wallet"` | `PERMISSION_DENIED` |
| 12 | Unbounded Allocation Array / Live Flag Spoof | `/users/alice/sweeps/sw3` | `isSimulated: false` or `allocations.length == 15` | `PERMISSION_DENIED` |
