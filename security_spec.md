# HTI Surgery Calendar — Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths deny read and write operations.
2. **Verified Email Gate**: Every operation requires an authenticated Firebase user with `request.auth.token.email_verified == true`.
3. **RBAC Enforcement**: Only the bootstrapped clinic admin (`hticalendar20@gmail.com`) or active records in `/staff/{email}` can access clinic data.
   - `viewer`: read-only on `/surgeries`, `/surgeons`, `/settings/clinic`, and own `/staff/{email}`.
   - `editor`: `viewer` permissions plus create/update on `/surgeries` (excluding reopening/editing `Cancelled` cases and excluding deletes).
   - `admin`: full access across `/surgeries`, `/surgeons`, `/settings/clinic`, and `/staff`.
4. **Financial Math Integrity**: `totalCharges` must match `graftCount * ratePerGraft` (±0.05 tolerance) and `remainingBalance` must match `totalCharges - advancePayment` (±0.05 tolerance).
5. **Conditional Procedure Field**: When `procedureType == 'Other'`, `procedureOther` must be non-empty (1–160 chars).
6. **International Phone Format**: `patientPhone` must strictly follow E.164 format `^\+[0-9]{6,18}$` paired with a 2-letter ISO country code.
7. **Immutable Audit Fields & Server Timestamps**: `createdAt`, `createdByUid`, `createdByEmail`, `addedByEmail`, and `email` cannot be altered after creation. `createdAt` and `updatedAt` must equal `request.time`.
8. **Strict Key Allowlists**: Every document uses `hasAll()` + `hasOnly()` on create and `affectedKeys().hasOnly()` on update.

## 2. Adversarial Test Scenarios ("Dirty Dozen")
1. Unauthenticated read on `/surgeries`.
2. Signed-in Gmail user not listed in `/staff` listing `/surgeries`.
3. Spoofed admin email with `email_verified: false` reading `/staff`.
4. Viewer attempting to create or update a `/surgeries` entry.
5. Self-registration in `/staff/{ownEmail}` with `role: 'admin'` by non-bootstrapped user.
6. Editor attempting to delete a `/surgeries` document.
7. Editor attempting to change `/settings/clinic` or add `/staff`.
8. Shadow update injecting `isAdmin: true` into `/surgeries/{id}`.
9. Tampered financial totals (`graftCount: 2000, ratePerGraft: 2, totalCharges: 100`).
10. Invalid `surgeryId` exceeding 128 chars or containing unsafe characters.
11. Backdated `createdAt` / client-supplied `updatedAt` timestamp != `request.time`.
12. `procedureType: 'Other'` submitted with empty `procedureOther: ''`.
