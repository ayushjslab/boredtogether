# Security and moderation

The launch policy is 18+. The checkbox is self-declaration and does not verify age. Guests have pseudonymous sessions. The system cannot establish that every session belongs to a distinct human.

## Controls

- Session cookies use HMAC signatures, expiry, HttpOnly and SameSite=Lax. Production requires HTTPS and sets Secure.
- Socket connections and session creation validate origins. Inputs are bounded with Zod. React renders text as text.
- The server bounds message lengths, movement and payload sizes, limits actions, detects repeated messages and filters a small set of unsafe phrases. These filters are limited and require human review.
- Guests can block another guest and report a message. Blocking hides that author’s messages and topics for the blocker and prevents gestures between blocked guests. Guests can undo a block from their guest settings. The report form is usable on touchscreens.
- The operator opens `/admin` and enters `ADMIN_TOKEN`. The token stays in page memory. Operators can review reports, remove a message from chat without deleting its report evidence, suspend a guest for one hour, resolve reports and approve or reject guestbook notes. Reviewing and removing content are separate actions.
- The admin token must be unique, random, kept out of source control and rotated if exposed. Admin API routes use bearer authorization and rate limits.
- Production response headers include a content security policy, frame denial and disabled camera, microphone and geolocation permissions.

## Retention

Public chat is limited to 24 hours and 100 recent messages. The database cleanup runs hourly, so physical deletion can lag the public cutoff. Report evidence is removed after 30 days, and guestbook notes after seven days, on the same cleanup schedule. Approved notes are refreshed at the UTC day boundary. Guest profiles, blocks, visit aggregates, activity results and world records persist until an operator removes them. Database backups follow the provider's retention policy.

Country is optional and is never included in public profiles. Daily country totals are shown only for selections with at least five guests. Time spent is approximate and flushed about once per minute and on disconnect.

## Operational limits

Anonymous users can clear cookies or automate browsers. The app does not provide identity verification, comprehensive content moderation, end-to-end encryption or a reliable defense against determined abuse. Add operational review, abuse monitoring, backups, provider-level rate limits and an incident response process before a public launch. Proxy trust must match the deployment's actual forwarded-header behavior. Do not enable it for directly exposed servers.
