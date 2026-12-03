import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDirectClient } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, "schema.sql");

/**
 * Apply schema.sql over Neon's DIRECT (unpooled) connection string.
 * Does NOT insert any default/demo seed rows — all data is entered by users.
 */
export async function runMigrationsAndSeed() {
  const client = await createDirectClient();
  try {
    const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
    await client.query(schemaSql);
    return { ok: true };
  } finally {
    await client.end();
  }
}

// Allow running directly via `npm run db:migrate`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMigrationsAndSeed()
    .then(() => {
      console.log("Neon Postgres schema migrated successfully (no default seed data).");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Neon Postgres migration failed:", err);
      process.exit(1);
    });
}
