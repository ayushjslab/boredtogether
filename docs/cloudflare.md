# Cloudflare Workers deployment

The Cloudflare target is designed for small rooms and free-tier evaluation. Next.js is statically exported and served by Workers Static Assets. The global LoungeRoom Durable Object serves same-origin HTTP APIs and native WebSocket sessions and uses its own SQLite database. No separately hosted PostgreSQL, Redis, R2 or container is needed on this target. The original Node/Socket.IO/PostgreSQL deployment remains available.

## Deploy from GitHub

1. Open the Cloudflare dashboard. Under Compute, navigate to Workers & Pages, select Create application and connect GitHub.
2. Import `mridulsharma-se/boredtogether`, branch `main`.
3. The Worker name must be `boredtogether`. Root directory is the repository root (leave blank or use `/` as the dashboard indicates).
4. Build command: `npm run build:cloudflare`. Deploy command: `npx wrangler deploy`. Use Node.js 22 or newer for the build.
5. Deploy. The first deployment creates the `LOUNGE` SQLite-backed Durable Object through the migration in `wrangler.jsonc`.
6. Open the Worker, Settings, Variables and Secrets. Add two separate **Secret** values, `SESSION_SECRET` and `ADMIN_TOKEN`. Generate each with `openssl rand -hex 32`. Deploy the settings. The session endpoint fails closed until SESSION_SECRET is configured.
7. Test using the Worker’s workers.dev URL. Check `/health`: configured should be true. Join from two browser profiles, try chat and voting, and contribute to the world.
8. When the Cloudflare DNS zone is active, open the Worker settings, Domains & Routes, Add, Custom Domain. Enter `boredtogether.online`. Cloudflare provisions the associated DNS and HTTPS certificate. Add the www hostname separately if wanted. No manual origin IP record is required for a Worker custom domain.

The room admits at most 40 distinct guest sessions, including reconnects without duplicate seats. When full, visitors can retry after a guest leaves. This is a protective limit, not a production capacity guarantee.

The database is isolated from the Node/PostgreSQL target; switching hosts does not automatically migrate existing guests or historical data.

## Local testing

```sh
npm ci
npm run typecheck:cloudflare
npm run build:cloudflare
cp .dev.vars.example .dev.vars
# Replace both placeholder secret values
npm run dev:cloudflare
```

Run the local Worker runtime smoke test:

```sh
npm run test:cloudflare
```

This builds and bundles the Worker without publishing it, uses a disposable local SQLite Durable Object, and exercises authorization, real WebSocket sessions, chat, shared-world writes, vote synchronization, reconnection and persistence across restart.

## Costs and limitations

SQLite-backed Durable Objects are available on the Workers Free plan, subject to daily compute, request and storage limits shared by the account. The $5/month Workers Paid plan includes allocations and charges for additional usage. Current limits and prices are documented at https://developers.cloudflare.com/durable-objects/platform/pricing/.

This implementation uses standard WebSocket listeners and an in-memory shared room engine inside the Durable Object. It does not use WebSocket hibernation yet. While visitors are connected, the object stays active, so billable duration can accumulate even when chat is idle. The one-second room tick stops when all sockets close, and a maintenance alarm checks persisted data hourly. Room votes and ongoing activities are transient across Worker restarts; guest profiles, notes, reports, chat history, completed results and daily worlds are persisted. A production load test, moderation operations, monitoring and quota review are still necessary. No capacity or zero-cost guarantee is implied.

Official references:

- https://developers.cloudflare.com/workers/ci-cd/builds/
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
