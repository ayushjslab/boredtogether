import { Pool } from "pg";
import nextEnv from "@next/env";
import { loadMigrations, migrate } from "./migrations";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--dry-run")) throw new Error("Usage: npm run migrate [-- --dry-run]");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const dryRun = args.includes("--dry-run");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  const pending = await migrate(pool, await loadMigrations(), dryRun);
  console.log(dryRun ? "Validated and rolled back" : "Applied", pending.join(", ") || "no pending migrations");
} finally {
  await pool.end();
}
