# Commonplace Firestore Security Specification

## 1. Data Invariants

1. **Strict Owner Isolation (PII Protection)**: A `UserProfile` document at `/users/{userId}` may only be read or written by the verified authenticated user whose `request.auth.uid == userId`. Listing `/users` is strictly prohibited.
2. **Master Gate Subcollection Integrity**: Every `JournalEntry` at `/users/{userId}/entries/{entryId}` belongs to an existing parent `/users/{userId}` document, has `uid == userId == request.auth.uid`, and cannot be accessed, listed, modified, or deleted by any other user.
3. **Immutable Ownership & Temporal Integrity**: On creation, `createdAt` and `updatedAt` must equal `request.time`. On every update, ownership fields (`uid` / `authorUid`) and `createdAt` are immutable and `updatedAt` must equal `request.time`.
4. **Action-Scoped Updates & Strict Blueprint Bounds**: Updates to `JournalEntry` and `CommunityEntry` must pass full schema validation and mutate only keys belonging to explicit allowed actions. All strings and arrays enforce strict size bounds synchronized with `firebase-blueprint.json`.
5. **Verified Identity**: All read and write operations require `request.auth != null && request.auth.token.email_verified == true`.
6. **Opt-In Community Sharing Separation**: Public community entries at `/communityEntries/{entryId}` never store PII (`email`) or private reflection answers. Creating a `CommunityEntry` requires an existing matching private entry at `/users/{auth.uid}/entries/{entryId}`, starts with `resonanceCount == 0` and `noteCount == 0`, and sets `visibility == 'public'`.
7. **Mutually Atomic Resonance & Note Counters**:
   - Incrementing or decrementing `communityEntries/{entryId}.resonanceCount` by exactly `±1` is ONLY permitted inside an atomic batch that simultaneously creates or deletes `/communityEntries/{entryId}/resonances/{request.auth.uid}` (verified via `exists` + `existsAfter` and `getAfter`).
   - Incrementing or decrementing `communityEntries/{entryId}.noteCount` by exactly `±1` is ONLY permitted inside an atomic batch that simultaneously creates or deletes `/communityEntries/{entryId}/notes/{lastNoteId}` (verified via `exists` + `existsAfter` and `getAfter`).
   - Encouraging notes may only be deleted by the note's own author or the owner of the parent community entry.
8. **Mutually Atomic Note Appreciations**: Incrementing or decrementing `notes/{noteId}.appreciationCount` by exactly `±1` is ONLY permitted inside an atomic batch that simultaneously creates or deletes `/communityEntries/{entryId}/notes/{noteId}/appreciations/{request.auth.uid}`.
9. **Verified Anti-Spam Private Notifications**: Notifications under `/users/{recipientUid}/notifications/{notificationId}` are strictly readable, mark-read updatable, and deletable by `isOwner(recipientUid)`. Another verified user may ONLY `create` an unread notification where `actorUid == request.auth.uid`, `actorUid != recipientUid`, and the referenced public community entry (or note for `note_appreciated`) is genuinely owned by `recipientUid`.

## 2. Adversarial Payloads Matrix

| # | Attack Vector | Target Path | Expected Result |
|---|--------------|-------------|-----------------|
| 1 | **Identity Spoofing** — Create private entry with `uid: "victim-uid"` | `/users/attacker/entries/e1` | `PERMISSION_DENIED` |
| 2 | **Cross-User PII Read** — Authenticated user attempts `get` on another user's profile | `/users/victim` | `PERMISSION_DENIED` |
| 3 | **User Directory Enumeration** — Authenticated user attempts `list` on `/users` | `/users` | `PERMISSION_DENIED` |
| 4 | **Shadow Field Injection** — Create entry with extra ghost field `isAdmin: true` | `/users/attacker/entries/e2` | `PERMISSION_DENIED` |
| 5 | **Unverified Email Bypass** — Signed-in token with `email_verified: false` writes entry | `/users/attacker/entries/e3` | `PERMISSION_DENIED` |
| 6 | **Oversized Content (DoW)** — Create entry with `content` exceeding 12,000 characters | `/users/attacker/entries/e4` | `PERMISSION_DENIED` |
| 7 | **Path Variable ID Poisoning** — Create entry with 200-char or invalid-char `entryId` | `/users/attacker/entries/bad$id!...` | `PERMISSION_DENIED` |
| 8 | **Client Timestamp Forgery** — Create entry with backdated `createdAt` | `/users/attacker/entries/e5` | `PERMISSION_DENIED` |
| 9 | **Immutable Field Tampering** — Update entry attempting to alter `createdAt` or `uid` | `/users/attacker/entries/valid1` | `PERMISSION_DENIED` |
| 10 | **Value Poisoning on Allowed Key** — Update `reflectionQuestions` with wrong element type | `/users/attacker/entries/valid1` | `PERMISSION_DENIED` |
| 11 | **Orphaned Private Write** — Create private entry when parent `/users/{uid}` does not exist | `/users/orphan/entries/e6` | `PERMISSION_DENIED` |
| 12 | **Cross-User Private List Scraping** — Attacker attempts `list` on `/users/victim/entries` | `/users/victim/entries` | `PERMISSION_DENIED` |
| 13 | **Community Author Spoofing** — Publish community entry with `authorUid: "victim"` | `/communityEntries/e1` | `PERMISSION_DENIED` |
| 14 | **Non-Atomic Resonance Counter Inflation** — Update `resonanceCount: +5` without batch resonance doc | `/communityEntries/e1` | `PERMISSION_DENIED` |
| 15 | **Non-Atomic Note Counter Tampering** — Update `noteCount: +1` without creating note in batch | `/communityEntries/e1` | `PERMISSION_DENIED` |
| 16 | **Unauthorized Note Deletion** — Third-party user attempts to delete another user's encouraging note | `/communityEntries/e1/notes/n1` | `PERMISSION_DENIED` |
| 17 | **Oversized Encouraging Note** — Post note with `body` > 500 characters | `/communityEntries/e1/notes/n2` | `PERMISSION_DENIED` |
| 18 | **Resonance Enumeration** — Attempt `list` on `/communityEntries/e1/resonances` | `/communityEntries/e1/resonances` | `PERMISSION_DENIED` |
| 19 | **Non-Atomic Note Appreciation Inflation** — Update `appreciationCount: +10` without batch marker | `/communityEntries/e1/notes/n1` | `PERMISSION_DENIED` |
| 20 | **Cross-User Notification Inbox Read** — Attacker attempts `list` on victim notifications | `/users/victim/notifications` | `PERMISSION_DENIED` |
| 21 | **Spam Notification to Non-Owner** — Send `resonance` notification to user who does not own `entryId` | `/users/bystander/notifications/nf1` | `PERMISSION_DENIED` |
| 22 | **Notification Actor Spoofing** — Create notification with `actorUid != request.auth.uid` | `/users/victim/notifications/nf2` | `PERMISSION_DENIED` |
