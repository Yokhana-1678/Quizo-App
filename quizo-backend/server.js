import http from "node:http";
import { env } from "./src/config/env.js";
import { pool } from "./src/db/pool.js";
import { runMigrationsAndSeed } from "./src/db/migrate.js";
import { handleRequest } from "./src/app.js";

async function startServer() {
  // Apply Neon Postgres schema & initial seed over the direct unpooled endpoint
  await runMigrationsAndSeed();

  const server = http.createServer((req, res) => {
    handleRequest(req, res);
  });

  server.listen(env.PORT, () => {
    console.log(`Quizo Backend API (Neon Postgres) listening on http://localhost:${env.PORT}`);
    console.log(`Health check: http://localhost:${env.PORT}/api/health`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("[Quizo Backend Startup Failed]", err);
  process.exit(1);
});
