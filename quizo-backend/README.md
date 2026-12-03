# Quizo Backend (`quizo-backend`)

Node.js REST API backend for the **Quizo** Quiz & Live Poll app, backed by **Neon (Lakebase Postgres)**.

## Folder Structure
- `server.js` — HTTP server entry point (default `http://localhost:5000`); runs migrations on startup and cleanly closes the Neon Postgres pool on shutdown
- `neon.ts` — Neon project configuration (`postgres` service)
- `src/app.js` — CORS, routing, and centralized error handling
- `src/config/env.js` — `.env` configuration loader (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_BRANCH`, `JWT_SECRET`, `PORT`)
- `src/db/pool.js` — Shared `pg.Pool` (pooled `DATABASE_URL` for runtime queries) + direct client helper (`DATABASE_URL_UNPOOLED` for migrations)
- `src/db/schema.sql` — PostgreSQL schema (`users`, `sessions`, `quiz_results`, `session_history`, `notifications`, `password_reset_otps`)
- `src/db/migrate.js` & `src/db/seed.js` — Schema migration & idempotent initial data seeding
- `src/middleware/auth.js` — Bearer JWT authentication resolver
- `src/controllers/` — `authController.js`, `userController.js`, `sessionController.js`, `notificationController.js`
- `src/routes/index.js` — All `/api/*` REST routes (including `/api/health` checking Neon Postgres connectivity)
- `src/utils/` — Salted `scrypt` password hashing, HS256 JWT tokens, HTTP helpers, and EmailJS mailer

## Run Locally
```bash
# Run schema migrations & seed on Neon Postgres:
npm run db:migrate

# Start the API server:
npm start
# or auto-reload during development:
npm run dev
```

## API Endpoints
- `GET /api/health`
- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`
- `POST /api/auth/forgot-password`, `POST /api/auth/verify-otp`, `POST /api/auth/reset-password`
- `GET /api/users/me`, `PATCH /api/users/me`
- `GET /api/sessions`, `POST /api/sessions`, `GET /api/sessions/history`
- `GET /api/sessions/:code`, `POST /api/sessions/:code/join`, `POST /api/sessions/:code/vote`
- `POST /api/sessions/:code/results`, `GET /api/sessions/:code/results`
- `GET /api/notifications`, `POST /api/notifications/read-all`, `POST /api/notifications/:id/read`
