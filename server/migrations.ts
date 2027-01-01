import { readdir, readFile } from "node:fs/promises";
import type { Pool } from "pg";

export type Migration = { name: string; sql: string };

export async function loadMigrations(): Promise<Migration[]> {
  const directory = new URL("../migrations/", import.meta.url);
  const files = (await readdir(directory)).filter(file => file.endsWith(".sql")).sort();
  if (!files.length) throw new Error("No SQL migrations found");

  const versions = new Set<string>();
  return Promise.all(files.map(async file => {
    const match = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(file);
    if (!match || versions.has(match[1])) throw new Error("Invalid or duplicate migration number: " + file);
    versions.add(match[1]);
    const sql = await readFile(new URL(file, directory), "utf8");
    if (!sql.trim()) throw new Error("Empty migration: " + file);
    return { name: file.slice(0, -4), sql };
  }));
}

export async function migrate(pool: Pool, migrations: Migration[], dryRun = false): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize first-time initialization as well as upgrades on this same connection.
    await client.query("SELECT pg_advisory_xact_lock(83921504)");
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz DEFAULT now()
    )`);
    const history = await client.query<{ name: string }>("SELECT name FROM schema_migrations ORDER BY name");
    if (history.rows.some(({ name }, i) => migrations[i]?.name !== name)) {
      throw new Error("Migration history differs from local SQL files. Restore the original sequence.");
    }
    const pending = migrations.slice(history.rows.length);
    for (const { name, sql } of pending) {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
    }
    await client.query(dryRun ? "ROLLBACK" : "COMMIT");
    return pending.map(({ name }) => name);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
