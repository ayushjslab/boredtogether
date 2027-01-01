# Bored Together

What if being bored was multiplayer? A guest-first, real-time café lounge with public chat, shared activities and a daily world.

## Run locally

Use Node.js 22 or newer and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 in two independent browser profiles. With no database URL, development uses temporary in-memory storage. Restarting clears it. For persistence, set `DATABASE_URL` in `.env.local` and run `npm run migrate` before starting.

## What is included

- Responsive, original pixel café with movement, seats, avatars, moods and gestures.
- Optional public display-name selection during onboarding, anonymous random names by default, case-insensitive uniqueness among connected guests, and editable guest profiles.
- Signed guest sessions with self-declared 18+ consent, public chat, replies, reactions, mentions, typing indicators, reversible blocking and reporting.
- Server-controlled boredom voting, expiry, disconnect handling, cooldown and five optional activities.
- Daily shared world with one contribution per guest per UTC day, archived SVGs and a gallery.
- Draft-only conversation starters for quiet rooms. No automated participants, artificial messages, or AI chat.
- Topic wall, moderated guestbook, optional recurring event, aggregate daily summary and shareable summary card.
- Operator moderation and live message removal at `/admin`, privacy and community guidelines.
- PostgreSQL migrations, Docker deployment, tests and operational documentation.

## Verify

GitHub Actions runs the Node and Cloudflare checks on pull requests and pushes to `main`. The jobs use a temporary PostgreSQL service and a local Worker runtime. They require no deployment secrets.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:load
npm run typecheck:cloudflare
npm run test:cloudflare
```

For PostgreSQL tests, export `DATABASE_URL` in your shell pointing to a **fresh, disposable database**. The test role needs permission to create a temporary schema.

```sh
npm run migrate -- --dry-run
npm run migrate
TEST_DATABASE_URL="$DATABASE_URL" npm run test:postgres
```

The PostgreSQL test writes test data. Never point it at production. The browser test supports `CHROMIUM_PATH` for a locally installed Chromium binary. The load test uses local synthetic test clients only.

## Database changes

Add new migrations under `migrations/` using a unique three-digit prefix and a descriptive name such as `003_add_topic_index.sql`. Keep existing migration names and contents unchanged. The runner compares the ordered filenames with the applied history, then executes all pending files in one transaction. Leave transaction control to the runner. Use only SQL that can run inside a transaction.

Run `npm run migrate -- --dry-run` against a staging copy to execute the SQL and roll back the batch. This takes real database locks. Use `npm run migrate` to apply pending migrations. For a large existing database, schedule index creation during a low-traffic window because the new indexes can block writes during creation. Cloudflare manages its SQLite schema separately.

## Deploy

### Cloudflare

For Cloudflare Workers with SQLite-backed Durable Objects, see [Cloudflare deployment](docs/cloudflare.md). Builds use `npm run build:cloudflare` and `npx wrangler deploy`. This target requires no external database.

### Node and PostgreSQL

Use a single persistent Node web service and managed PostgreSQL. Render supports inbound WebSockets. Deploy from the repository as a Render **Web Service**, with build command `npm ci && npm run build` and start command `npm run migrate && npm start`. Alternatively build the included Dockerfile. Configure the secrets and HTTPS origin as described in [deployment](docs/deployment.md).

The app uses a custom Node HTTP server. Do not deploy this unchanged as a standard Vercel Next.js function. See [architecture](docs/architecture.md) for the single-instance boundary and a future scaling path.

## Documentation

- [Deployment and costs](docs/deployment.md)
- [Architecture and event flow](docs/architecture.md)
- [Activity extension guide](docs/activities.md)
- [Security and moderation](docs/security.md)
- [Verification and limitations](docs/verification.md)

## Repository layout

`app/` contains Next.js pages and styles. `components/` contains the interface and original SVG art. `lib/` holds shared types and validation. `server/` contains the HTTP/Socket.IO runtime, activity engine, storage and migrations runner. SQL migrations live in `migrations/`.

### Friends and private chat

Guests keep their chosen name after joining. Tap a username, use the chat menu or roster, or add someone from the Friends panel; the other guest must accept. Private encryption initializes automatically. A non-exportable device signing key restores the same guest identity when only the signed cookie is lost. Private conversations are encrypted client-side and require no external service. Browser-native translations target each visitor's device language when available; users can view originals or turn translation off. Guest identity and private keys live in the original browser, and recovery after clearing all browser data or on another device is not yet supported. Cloudflare SQLite creates the new tables automatically; PostgreSQL deployments must run `npm run migrate` to apply `003_social.sql` and `004_device_keys.sql`. See [security and moderation](docs/security.md) for threat-model and retention details.

### Miniature worlds and activities

The daily world rotates between four deterministic landscape palettes at midnight UTC. Choose from twelve original pixel-art objects, preview an empty plot, then confirm. A guest still has one daily contribution; the server returns only that guest's contribution status, never the contributor IDs. Old saved placements stay compatible. Daily artwork and finished collective creations can be exported as SVG.

Collective World allows three placements per guest (eight in solo mode); the existing server-side occupancy and participation limits apply. The room can finish it by filling all 60 plots. Finished creations remain visible for 30 seconds before cooldown. Crowd Control has three solvable maps: jump over the crate, interact with the key, then interact with the gate. Each five-second round tallies the room's votes; ties are randomly resolved and an abstention leaves Pip stationary. Mystery Button samples three distinct effects and does not trigger an effect when nobody votes. Room vs Mystery and Great Divide rotate through curated prompts without repeating within the running room process's current deck.

### Game shelf
Discover eight activities from the lounge: five original collective activities plus Memory Garden, Firefly Hunt, and Café Brainbreak. Choose a solo game when alone, or vote for a particular game with others. Chat remains open during play. Each added game is server-authoritative; secret answers and board state remain private until revealed.
