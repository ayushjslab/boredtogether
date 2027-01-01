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
- Signed guest sessions with self-declared 18+ consent, public chat, replies, reactions, mentions, typing indicators, blocking and reporting.
- Server-controlled boredom voting, expiry, disconnect handling, cooldown and five optional activities.
- Daily shared world with one contribution per guest per UTC day, archived SVGs and a gallery.
- Topic wall, moderated guestbook, optional recurring event, aggregate daily summary and shareable summary card.
- Operator moderation at `/admin`, privacy and community guidelines.
- PostgreSQL migrations, Docker deployment, tests and operational documentation.

## Verify

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:load
```

For the PostgreSQL integration test, use a **disposable** migrated database:

```sh
DATABASE_URL=postgres://... npm run migrate
TEST_DATABASE_URL=postgres://... npm run test:postgres
```

The PostgreSQL test writes test data. Never point it at production. The browser test supports `CHROMIUM_PATH` for a locally installed Chromium binary. The load test uses local synthetic test clients only.

## Deploy

For Cloudflare Workers with SQLite-backed Durable Objects, see [Cloudflare deployment](docs/cloudflare.md). Builds use `npm run build:cloudflare` and `npx wrangler deploy`. This target requires no external database.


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
