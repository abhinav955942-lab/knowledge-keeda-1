# Syllabex Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Email addresses (`email`) reside exclusively in `/users/{userId}` and are readable only by the owning authenticated user (`request.auth.uid == userId`). Public `/leaderboard/{userId}`, `/teams/{teamId}`, and `/teamFeed/{eventId}` documents contain zero PII.
2. **Identity Integrity**: Every user-owned document (`/users/{userId}`, subcollections, `/leaderboard/{userId}`, `/teamFeed/{eventId}`, `/customTopics/{topicId}`) must enforce `uid == request.auth.uid` (or `ownerId == request.auth.uid`) and `request.auth.token.email_verified == true`.
3. **Strict Keys & Volumetric Bounds**: All writes validate `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and enforce `.size()` bounds on every string and array.
4. **Team Score Guardrails**: Team documents (`/teams/{teamId}`) allow authenticated verified members to atomically increment score counters within strict per-action delta bounds (`0 <= xpDelta <= 5000`, `memberCount` delta within `[-1, 1]`), while keeping `teamId`, `name`, `creatorUid`, `isPublic`, and `createdAt` immutable after creation.
5. **Temporal Integrity**: All `createdAt`, `updatedAt`, and `lastPracticedAt` timestamps must equal `request.time`.
6. **Master Gate & Immutability**: Subcollections under `/users/{userId}` verify existence of parent `/users/{userId}` and ownership; immutable audit logs (`/users/{userId}/attempts/{attemptId}` and `/teamFeed/{eventId}`) disallow client updates.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Ghost Field Shadow Create on `/users/{uid}`**: Payload includes all valid fields plus `isAdmin: true`. Expected: `PERMISSION_DENIED`.
2. **Identity Spoofing on `/leaderboard/{otherUid}`**: User A writes to `/leaderboard/{userB}` with `uid: userB`. Expected: `PERMISSION_DENIED`.
3. **PII Scrape on `/users/{otherUid}`**: User A attempts `get` or `list` on `/users/{otherUid}`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Write**: Authenticated token with `email_verified: false` attempts create on `/users/{uid}`. Expected: `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Document ID contains spaces or exceeds 128 chars (`/teams/bad id!!`). Expected: `PERMISSION_DENIED`.
6. **Score Inflation Attack on `/teams/{teamId}`**: User attempts to update `totalXp` by `+999999` in one write. Expected: `PERMISSION_DENIED`.
7. **Immutable Field Tampering on `/teams/{teamId}`**: Non-creator attempts to change `creatorUid` or `name` or `createdAt`. Expected: `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create `/teamFeed/{eventId}` with client-backdated `createdAt`. Expected: `PERMISSION_DENIED`.
9. **Attempt Log Tampering**: Update existing `/users/{uid}/attempts/{attemptId}` to change `accuracy` from 40 to 100. Expected: `PERMISSION_DENIED`.
10. **Array Exhaustion**: Write 50 items into `badges` array on `/users/{uid}` (max 32). Expected: `PERMISSION_DENIED`.
11. **Unbounded Query Scrape**: `list` query on `/customTopics` without filtering `ownerId == request.auth.uid`. Expected: `PERMISSION_DENIED`.
12. **Type Poisoning**: Update `/leaderboard/{uid}` setting `totalXp` to a string `"10000"`. Expected: `PERMISSION_DENIED`.
