# Verification and limitations

## Regression checks

The Verify workflow runs separate Node and Cloudflare jobs. To reproduce the checks locally, follow the [README](../README.md#verify). Run the suites sequentially because local servers share a default test port and both builds write to `.next`.

- `npm test` includes queue tests that count storage lookups for rejected actions and simulate a tab replacement while a lookup is pending.
- `npm run test:e2e` exercises two independent guests, delayed chat confirmations, replacement tabs, reconnection, mobile moderation controls, direct returning-guest entry and mobile gallery error recovery.
- `npm run test:postgres` exercises migrations, including an intentional failure, concurrent upgrades, UTC boundaries and the five-guest country threshold. Use a fresh disposable database for each run.
- `npm run test:cloudflare` bundles the Worker in dry-run mode and checks WebSocket synchronization, reversible blocking, message removal with preserved report evidence, and SQLite persistence across a local runtime restart.

## Original baseline

- TypeScript type checking and a Next.js production build passed.
- Automated unit and live Socket.IO tests passed for session signatures, validation, rate limits, vote thresholds, expiry, activity cleanup, daily placement constraints, message delivery, reports, blocking, reconnection and admin note review.
- Playwright passed with independent desktop (1440 × 900) and mobile (390 × 844) browser contexts. It covered consent, chat, voting, daily world synchronization and mobile overflow.
- A disposable PostgreSQL instance passed the migration and persistence integration test. A production-build smoke test also passed for HTTPS-origin validation, signed sessions and WebSocket presence.
- A local development-mode load run with 16 synthetic clients acknowledged 86 actions in 1,332 ms. Median acknowledgment was 3 ms and p95 was 6 ms. The run delivered 80 snapshots totaling approximately 523 KB of JSON. These results depend on the local environment and do not establish production capacity.

## Remaining limits

The coordinator, activity state and rate limits live in one process. A restart interrupts live activities and clears temporary topics. The database retains persisted records. Deployment on multiple replicas requires shared coordination and further testing.

There is no verified-human or verified-age mechanism. Abuse filters are basic and human moderation is needed. The initial load test does not measure internet latency, long-running memory growth, sustained traffic or failure recovery. Run a staging load test with the intended hosting plan before a public launch.

The web interface supports keyboard movement and touch placement, and honors reduced-motion preferences. Further assistive-technology testing and a formal security review remain advisable.
