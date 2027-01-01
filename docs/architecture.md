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

Chat history is limited to the latest 100 messages within 24 hours. Reports retain a copy of the reported message for up to 30 days. Notes are reviewed before publication and expire after seven days. Daily worlds are archived by date and rendered as deterministic SVGs without guest metadata. Activity state, room presence, topic votes and rate limits are ephemeral.

## Boundaries

Run exactly one application instance. Multiple instances would have independent presence, votes, rate limits and topic state. Before horizontal scaling, move coordination to a shared authoritative service with atomic operations, distributed locks and pub/sub, add a Socket.IO adapter, and test failover. PostgreSQL alone does not synchronize the in-memory engine.

The server computes presence, topic order and recent history once per broadcast, then applies each guest’s blocks and voting state. It still sends full personalized room snapshots. This is deliberately simple for the initial small room and has quadratic fan-out costs as occupancy grows. Profile before raising capacity. A larger deployment should use incremental events, bounded interest groups and measured backpressure.

## Events

Client events include `chat:send`, `chat:react`, `chat:typing`, `avatar:move`, `avatar:update`, `avatar:gesture`, `user:block`, `report:send`, `bored:toggle`, `activity:join`, `activity:action`, `activity:solo`, `world:contribute`, `topic:submit`, `topic:vote`, `note:submit` and `presence:heartbeat`. Both transports report a missing acknowledgment after eight seconds. The chat composer prevents duplicate submits while waiting and keeps drafts in memory across reconnects. A timeout leaves delivery uncertain, so the client does not retry a send automatically. Server events include `room:state`, `room:notice` and `avatar:gesture`. See `lib/protocol.ts` for types and `lib/validation.ts` for validators.
