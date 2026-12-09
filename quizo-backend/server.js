import http from "node:http";
import { env } from "./src/config/env.js";
import { pool } from "./src/db/pool.js";
import { runMigrationsAndSeed } from "./src/db/migrate.js";
import { handleRequest } from "./src/app.js";

async function startServer() {
  // Apply Neon Postgres schema & initial seed over the direct unpooled endpoint
  await runMigrationsAndSeed();

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error("[Quizo Unhandled Request Error]", err);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Internal server error." }));
      }
    });
  });

  server.listen(env.PORT, () => {
    console.log(`Quizo Backend API (Neon Postgres) listening on http://localhost:${env.PORT}`);
    console.log(`Health check: http://localhost:${env.PORT}/api/health`);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        console.error("[Quizo Shutdown Pool Error]", err);
      }
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("[Quizo Backend Startup Failed]", err);
  process.exit(1);
});
