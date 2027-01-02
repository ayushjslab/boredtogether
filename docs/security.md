# Security and moderation

The launch policy is 18+. The checkbox is self-declaration and does not verify age. Guests have pseudonymous sessions. The system cannot establish that every session belongs to a distinct human.

## Controls

- Session cookies use HMAC signatures, expiry, HttpOnly and SameSite=Lax. Production requires HTTPS and sets Secure.
- Socket connections and session creation validate origins. Inputs are bounded with Zod. React renders text as text.
- The server bounds message lengths, movement and payload sizes, limits actions, detects repeated messages and filters a small set of unsafe phrases. These filters are limited and require human review.
- Guests can block another guest and report a message. Blocking hides that author’s messages and topics for the blocker and prevents gestures, friend requests and private messages between blocked guests. Guests can undo a block from their guest settings. The report form is usable on touchscreens.
- The operator opens `/admin` and enters `ADMIN_TOKEN`. The token stays in page memory. Operators can review reports, remove a message from chat without deleting its report evidence, suspend a guest for one hour, resolve reports and approve or reject guestbook notes. Reviewing and removing content are separate actions.
- The admin token must be unique, random, kept out of source control and rotated if exposed. Admin API routes use bearer authorization and rate limits.
- Production response headers include a content security policy, frame denial and disabled camera, microphone and geolocation permissions.

## Retention

Public chat is limited to 24 hours and 100 recent messages. The database cleanup runs hourly, so physical deletion can lag the public cutoff. Report evidence is removed after 30 days, and guestbook notes after seven days, on the same cleanup schedule. Approved notes are refreshed at the UTC day boundary. Guest profiles, blocks, visit aggregates, activity results and world records persist until an operator removes them. Database backups follow the provider's retention policy.

Country is optional and is never included in public profiles. Daily country totals are shown only for selections with at least five guests. Time spent is approximate and flushed about once per minute and on disconnect.

## Operational limits

Anonymous users can clear cookies or automate browsers. The app does not provide identity verification, comprehensive content moderation, or a reliable defense against determined abuse. Add operational review, abuse monitoring, backups, provider-level rate limits and an incident response process before a public launch. Proxy trust must match the deployment's actual forwarded-header behavior. Do not enable it for directly exposed servers.

## Persistent guests and private-chat encryption

Guest names are immutable after creation. Friend codes use the full unique guest UUID (not an authentication secret). The 365-day signed cookie is renewed on session lookup. Device recovery can restore access after cookie loss. Friendship is mutual, with up to 100 relationships and one request per unordered pair. Requests, sends, key registration, reports and blocking are authenticated and serialized with room state; only accepted, non-blocked, non-banned participants may access their conversation.

Private messages use browser Web Crypto: non-extractable P-256 ECDH private keys in IndexedDB, HKDF-SHA-256 with both identities and public keys, and AES-256-GCM with a fresh random 96-bit IV and authenticated message ID, sender and recipient. The service stores only encrypted envelopes and necessary metadata. Public encryption keys are immutable; contacts' first observed keys are pinned locally, and mismatches fail closed. Compare the full fingerprints out of band for stronger identity verification; there is no automatic cryptographic identity proof on first contact. HTTPS/WSS protects public traffic in transit but public messages are server-readable for moderation. Private chat has no forward secrecy, key recovery, key rotation, multi-device sync or protection from compromised browsers/site JavaScript. No cryptographic audit has been conducted. Age and identity remain self-declared.

Private encrypted messages expire after 30 days and only the latest 100 per conversation are returned. Reports intentionally disclose the selected message and reason to moderators (recipient-supplied evidence is not independently authenticated plaintext). Public chat moderation remains unchanged. Both types of reports expire after 30 days.

Translation uses browser-native LanguageDetector and Translator APIs, detects the source language and targets the browser's preferred language. It runs locally when supported, with original text retained and an opt-out switch. On first model download a user gesture may be required; unsupported or unavailable models fall back to originals. There is no external translation API, no API key, and no guaranteed universal language coverage.

### Device-bound guest recovery

A non-exportable ECDSA P-256 signing key in IndexedDB can recover the original guest session after cookie loss. The server registers its public key only with an authenticated guest cookie and never allows replacement; recovery uses an expiring, single-use, identity-bound random challenge and a valid signature, with origin checks and rate limits. The key is separate from the encryption key; recovery issues a fresh signed HttpOnly cookie, does not bypass suspensions, and cannot restore keys if all browser data is removed. In-app browser storage may be separate or ephemeral. There is no device fingerprinting.

### Café privacy and recovery

Table conversations are membership-restricted and readable by the service. Recent history is shared with new arrivals. Reported messages and board entries go to moderators. Block checks apply in both directions to café interactions, including when an author disconnects. A private chess game sends no board to third parties. The public availability indicator only says that the board is occupied.

A guest with a valid session can create one temporary device sign-in code. The server generates 24 random bytes and keeps only the latest code for that guest in room process memory for two minutes. An unsigned browser must accept the rules and self-declare age. The code is consumed before asynchronous checks and suspensions still apply. Device endpoints use the existing origin checks and rate limit. Do not send codes to other people or put them in URLs. This feature grants a guest session, including social actions. It does not copy or rotate private message keys.

The daily vote key is a guest identity and UTC day. A fresh guest identity can vote separately. Old ballots and expired notes are pruned during maintenance, which can lag display expiry. Passports retain counters and a favourite seat until reset. See [Inside the café](activities.md) for limits and storage details.
