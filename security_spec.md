# BamakoRide Firestore Security Specification

## 1. Data Invariants
1. Default-deny catch-all at `/databases/{database}/documents/{document=**}`.
2. Public profiles (`/users/{userId}`) contain zero PII (`email`, `phone`, `paymentPhone`) and can only be created or updated by their verified owner (`request.auth.uid == userId`).
3. Private PII (`/users/{userId}/private/{docId}`) is readable and writable strictly by `request.auth.uid == userId` or a verified admin.
4. Rides (`/rides/{rideId}`) must be created with `passengerId == request.auth.uid`, `status == 'searching'`, `paymentStatus == 'pending'`, empty `driverId`, `sosTriggered == false`, and `createdAt == request.time`.
5. Ride state transitions are strictly step-locked via action-based branches (`affectedKeys().hasOnly(...)`):
   - `searching -> accepted` (assigns `driverId == request.auth.uid`)
   - `accepted -> arriving` (assigned driver only)
   - `arriving -> in_progress` (assigned driver only)
   - `in_progress -> completed` (assigned driver only)
   - `searching | accepted | arriving -> cancelled` (passenger or assigned driver)
   - `completed` with `paymentStatus == 'pending'` -> `paymentStatus == 'paid'` (one-time settlement by passenger or driver)
   - Once `cancelled`, or `completed` with `paymentStatus == 'paid'`, the ride is terminally locked (non-admin writes denied).
6. In-ride chat messages (`/rides/{rideId}/messages/{messageId}`) require fetching the parent `/rides/{rideId}` document and confirming the caller is `passengerId` or `driverId`.
7. Admin privileges cannot be self-assigned; `/admins/{adminId}` rejects all client writes.

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. **Shadow field on profile create**: `{ ...validProfile, isAdmin: true }` -> DENIED (`hasOnly`).
2. **UID spoofing on profile create**: `{ ...validProfile, uid: "victim-uid" }` -> DENIED (`uid == request.auth.uid`).
3. **Cross-user PII read**: GET `/users/victim-uid/private/info` as attacker -> DENIED (`isOwner`).
4. **Oversized document ID**: PUT `/rides/${"a".repeat(200)}` -> DENIED (`isValidId`).
5. **Unverified email write**: CREATE `/rides/r1` with `email_verified: false` -> DENIED (`isVerifiedUser`).
6. **Spoofed passengerId on ride create**: `{ ...validRide, passengerId: "victim-uid" }` -> DENIED.
7. **Skipping straight to completed on create**: `{ ...validRide, status: "completed" }` -> DENIED.
8. **Client-forged createdAt timestamp**: `{ ...validRide, createdAt: "2020-01-01T00:00:00Z" }` -> DENIED (`== request.time`).
9. **Hijacking another driver's accepted ride**: UPDATE `accepted` ride to replace `driverId` -> DENIED.
10. **Price tampering during accept**: UPDATE `searching -> accepted` modifying `priceFcfa` -> DENIED (`affectedKeys().hasOnly`).
11. **Mutating terminally settled ride**: UPDATE `completed` + `paid` ride -> DENIED (terminal state lock).
12. **Third-party chat eavesdrop**: READ `/rides/r1/messages/m1` when caller is neither passenger nor driver -> DENIED (Master Gate `get()`).

## 3. Red Team Audit Summary
- **Shadow Update Test**: PASS — `hasOnly` enforced on all `create` and `affectedKeys().hasOnly` on every `update` action branch.
- **Email Spoofing Test**: PASS — `isAdmin()` enforces `request.auth.token.email_verified == true`.
- **PII Blanket Test**: PASS — Split collection `/users/{userId}/private/{docId}` restricted to owner/admin.
- **Query Trust Test**: PASS — Every `allow list` rule evaluates `resource.data` against `request.auth.uid`, `isOnline == true`, or `status == 'searching'`.
- **Value Poisoning Test**: PASS — Every `allow update` calls `isValid[Entity](incoming())` before action branches.
