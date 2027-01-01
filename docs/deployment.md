# Deployment and costs

For the Cloudflare Workers / SQLite Durable Object target, see [Cloudflare deployment](cloudflare.md). The remainder of this guide covers the original Node/PostgreSQL target.

## Recommended initial deployment

Use one persistent Render Web Service for the custom Node server and one managed PostgreSQL database. Render documents WebSocket support on web services. Keep the service at one instance because the room coordinator is in memory.

1. Create a Render PostgreSQL database in your chosen region.
2. Create a Web Service from this repository, using Node 22 or newer.
3. Set the build command to `npm ci && npm run build` and the start command to `npm run migrate && npm start`. Set the health check path to `/health`.
4. Set `DATABASE_URL` to the database's internal connection string. Use the provider's TLS requirements when connecting over a public URL.
5. Set `PUBLIC_ORIGIN` to the final HTTPS origin, for example `https://your-service.onrender.com`. It must match the browser origin exactly.
6. Generate separate secrets for `SESSION_SECRET` and `ADMIN_TOKEN` using `openssl rand -hex 32`. Keep them in the host's secret settings.
7. Deploy, open the site, join from two browsers and confirm chat and voting work. Visit `/admin` to review reports and notes.

Render supplies `PORT`. Configure `TRUST_PROXY=1` only after confirming that your edge sanitizes forwarded client addresses. Otherwise the rate limiter uses the direct peer address, which can group users behind a proxy. Add a custom domain by updating `PUBLIC_ORIGIN` to that domain after TLS is ready.

The Dockerfile builds the same application and runs migrations before starting. Supply the same environment variables and expose the configured port. Use a persistent runtime with WebSocket upgrade support.

## Configuration

See `.env.example`. `MAX_PARTICIPANTS` defaults to 40 (configurable downward) as a protective ceiling, not a tested capacity claim. `ACTIVITY_COOLDOWN_MS` defaults to 30000. Set `EVENT_UTC_HOUR` to 0–23 to schedule one daily event. `EVENT_ACTIVITY` accepts the five activity IDs in the activity guide. Times are displayed in the visitor's local timezone.

## Cost estimate

Render's published example lists a $7/month web service, $6/month PostgreSQL compute and storage at $0.30/GB/month. At 5 GB, that example totals about $14.50/month before bandwidth, taxes and optional add-ons. Verify current prices and region availability before purchase.

Free web services can spin down after 15 minutes without traffic. Free Render PostgreSQL expires after 30 days. Use free tiers for evaluation only and plan a durable database for launch. No Redis or paid AI service is required for this single-instance version.

Official references

- https://render.com/docs/websocket
- https://render.com/docs/web-services
- https://render.com/docs/free
- https://render.com/hosting/apis
- https://render.com/pricing

Vercel also documents WebSockets on Fluid compute, with connection duration limits. This repository's in-memory coordinator and custom server require a persistent process, so deploying it unchanged as a conventional Vercel Next.js project is unsupported. See https://vercel.com/docs/functions/websockets.
