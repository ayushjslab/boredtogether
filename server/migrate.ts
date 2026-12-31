import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(83921504)");
    const exists = await client.query("SELECT 1 FROM schema_migrations WHERE name=$1", ["001_initial"]);
    if (!exists.rowCount) {
      await client.query(await readFile("migrations/001_initial.sql", "utf8"));
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", ["001_initial"]);
    }
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
} finally { await pool.end(); }
