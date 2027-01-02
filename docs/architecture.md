# Architecture

The implementation uses Next.js App Router, React and TypeScript for the interface. A custom Node HTTP server serves Next pages, JSON endpoints and Socket.IO on the same origin. CSS and original SVG pixel art provide the visual system without external art assets.

## Runtime

1. The browser posts age and rules consent to `/api/session`. The server creates or restores a guest and sets a signed, HTTP-only cookie.
2. Socket.IO validates the cookie, guest status and request origin. One socket per guest is counted in presence. Reconnection replaces the previous socket.
3. The room checks rate limits and payloads before queueing storage work. It verifies the current connection after reading ban status so a replaced tab cannot act on a stale session. A serialized work queue protects votes and database writes in the single process. Snapshots are personalized for blocks and activity votes and coalesced to at most one broadcast per 200 ms.
4. Heartbeats expire after 70 seconds. Movement is bounded and rate limited. CSS interpolates positions between updates.
5. A one-second server tick advances activities, clears typing, reconciles votes, rolls over the UTC world and checks the optional daily schedule.

## Storage

PostgreSQL stores guest profiles, daily visits and time, chat, blocks, reports, moderated notes, completed activities and world placements. SQL constraints enforce one daily placement per guest and one object per cell. The migration runner holds a PostgreSQL advisory lock from history initialization through commit or rollback. The summary aggregates visits once and counts activity completions in a half-open UTC day range. Development without a database uses a separate in-memory store.

General and opt-in 18+ chats have separate server-enforced histories, each limited to the latest 100 messages within 24 hours. Messages from before channels were introduced remain in General until their normal expiry; they are not automatically classified. A guest must explicitly self-declare adulthood to enter 18+ chat; this is not age verification. The server only sends a channel's messages, typing state and mention candidates to guests in that channel. Reports retain a copy of the reported message for up to 30 days. Archived world records remain stored, but the world, guestbook, topic wall and old group games are no longer offered. Chess state, room presence and rate limits are ephemeral.

## Boundaries

Run exactly one application instance. Multiple instances would have independent presence, votes, rate limits and topic state. Before horizontal scaling, move coordination to a shared authoritative service with atomic operations, distributed locks and pub/sub, add a Socket.IO adapter, and test failover. PostgreSQL alone does not synchronize the in-memory engine.

The server computes presence, topic order and recent history once per broadcast, then applies each guest’s blocks and voting state. It still sends full personalized room snapshots. This is deliberately simple for the initial small room and has quadratic fan-out costs as occupancy grows. Profile before raising capacity. A larger deployment should use incremental events, bounded interest groups and measured backpressure.

## Events

Client events include `cafe:action`, `chat:switch`, `chat:send`, `chat:react`, `chat:typing`, `chess:join`, `chess:move`, `chess:leave`, avatar gestures, blocking, reports and presence heartbeats. Mentions are resolved server-side against guests in the same channel, respect blocks, and send an in-app `chat:mention` event after the message is saved. Both transports report a missing acknowledgment after eight seconds. The chat composer prevents duplicate submits, keeps separate drafts for each channel, and does not retry an uncertain send automatically. See `lib/protocol.ts` for types and `lib/validation.ts` for validators.

## Café state

Both transports share the schema in `lib/cafe.ts` and the same room coordinator. `server/tables.ts` owns the transient seat maps and per-member conversation views. `server/chess.ts` separates opt-in game listings from participant and viewer boards. `server/community.ts` caches notes, votes and passports. The server builds a separate snapshot per connection, so guests cannot access another table's conversation or another passport by changing the interface.

The coordinator serializes actions before mutating the single room. A unique day and guest key enforces the ballot limit in persistent storage. Both passport counters for a new game are saved together in a single statement. Avatar movement stays in memory. A restart clears live interactions. PostgreSQL and Durable Object SQLite restore ballots, notes and passport counters. Local memory mode resets everything. See [Inside the café](activities.md) for expiry and reconnection behavior.
