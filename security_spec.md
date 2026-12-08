# Security Specification — Lestimer & Observatie

## 1. Data Invariants
1. Every observation document at `/users/{userId}/observations/{observationId}` belongs strictly to the authenticated, email-verified user whose UID equals both `{userId}` and `resource.data.ownerId`.
2. Both `{userId}` and `{observationId}` must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) on single-document operations.
3. No unauthenticated or unverified user can read, list, create, update, or delete any observation.
4. `createdAt` and `ownerId` are immutable once created (`incoming().createdAt == existing().createdAt` and `incoming().ownerId == existing().ownerId`).
5. `createdAt` (on create) and `updatedAt` (on create and update) must equal `request.time`.
6. Every string and array field has strict size/type bounds (`lessonInfo.title <= 160`, `timelineSegments <= 500`, `lessonParts <= 200`, `logs <= 1000`, `accum.size() == 4`, `categories.size() == 4`) and zero ghost fields (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).
7. Shared observations at `/sharedObservations/{shareId}` disallow `list` queries (`allow list: if false`) so links cannot be enumerated, allow `get` only for valid IDs (`isValidId(shareId)`), and restrict `create`/`update`/`delete` strictly to the verified `ownerId` without storing any user email/account PII.
8. Every observation template at `/users/{userId}/templates/{templateId}` belongs strictly to the verified owner (`{userId} == resource.data.ownerId == request.auth.uid`), allows partial `lessonInfo` fields (`0..160` chars each), enforces `name` (`1..120` chars) and `categories.size() == 4`, and forbids ghost fields and forged timestamps.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated read/write on private observations**: No auth context -> `PERMISSION_DENIED`.
2. **Unverified email write**: `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-user read (`get`)**: User B reads `/users/userA/observations/obs1` -> `PERMISSION_DENIED`.
4. **Cross-user query (`list`)**: User B lists `/users/userA/observations` -> `PERMISSION_DENIED`.
5. **Identity spoofing on create**: User A creates doc under `/users/userA/observations/obs1` or `/sharedObservations/share1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
6. **Ghost field injection on create**: Valid payload + `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Ghost field injection on update**: Valid update + `shadowField: "x"` -> `PERMISSION_DENIED`.
8. **Client-forged timestamp**: `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Mutating immutable `ownerId` or `createdAt` on update** -> `PERMISSION_DENIED`.
10. **Path ID poisoning**: `observationId` or `shareId` = `"bad/id!"` or >128 chars -> `PERMISSION_DENIED`.
11. **Array flooding (DoW)**: `logs` length > 1000 or `accum` length != 4 -> `PERMISSION_DENIED`.
12. **Shared observation list scraping / cross-user overwrite**: `list` on `/sharedObservations`, or User B attempting `create`/`update`/`delete` on User A's `/sharedObservations/{shareId}` -> `PERMISSION_DENIED`.
