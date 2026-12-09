import pg from "pg";
import { env } from "../config/env.js";
import { computeLiveStreak } from "../utils/streak.js";

const { Pool, Client } = pg;

if (!env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is missing in quizo-backend/.env. Run `neon deploy` or `neon env pull` first."
  );
}

/**
 * Normalize Neon connection string for pg v8/v9 compatibility so TLS uses
 * verify-full cleanly without triggering pg-connection-string deprecation warnings.
 */
function normalizeNeonUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get("sslmode") === "require") {
      parsed.searchParams.set("sslmode", "verify-full");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Pooled Neon Postgres connection (uses DATABASE_URL with -pooler for app traffic).
 * Long-running Node.js servers reuse this Pool cleanly across HTTP requests.
 */
export const pool = new Pool({
  connectionString: normalizeNeonUrl(env.DATABASE_URL),
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
});

pool.on("error", (err) => {
  console.error("[Neon Postgres Pool Error]", err.message);
});

/** Run a parameterized SQL query over the pooled connection */
export function query(text, params = []) {
  return pool.query(text, params);
}

/** Run a callback inside a PostgreSQL transaction with automatic rollback on error */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors if connection already closed
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Create a direct (non-pooled) Neon Postgres client using DATABASE_URL_UNPOOLED.
 * Best practice per Neon docs: always run schema migrations over the direct endpoint.
 */
export async function createDirectClient() {
  const client = new Client({
    connectionString: normalizeNeonUrl(env.DATABASE_URL_UNPOOLED),
  });
  await client.connect();
  return client;
}

/** Map a database user row to the frontend API user shape (excluding password_hash) */
export function mapUserRow(row) {
  if (!row) return null;
  const rawStats = row.stats || {};
  const liveStreak = computeLiveStreak(rawStats);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    rollNo: row.roll_no,
    department: row.department,
    avatarUrl: row.avatar_url,
    stats: {
      ...rawStats,
      ...liveStreak,
    },
    createdAt: row.created_at,
  };
}

/** Map a database session row to the frontend API session shape */
export function mapSessionRow(row) {
  if (!row) return null;
  const rawParticipants = Array.isArray(row.participants) ? row.participants : [];
  const hostEntry = rawParticipants.find((p) => p?.isHost);
  const participants = rawParticipants.map((p) => {
    if (!p || typeof p !== "object") return p;
    const { hostSecret: _ignored, email: _email, ...safeParticipant } = p;
    return safeParticipant;
  });
  return {
    code: row.code,
    type: row.type,
    title: row.title,
    hostName: row.host_name,
    hostId: hostEntry?.id || "",
    hostEmail: hostEntry?.email || "",
    status: row.status,
    participantCount: Math.max(Number(row.participant_count || 0), participants.length),
    timerSeconds: row.timer_seconds,
    participants,
    questions: row.questions || [],
    leaderboard: row.leaderboard || [],
    createdAt: row.created_at,
  };
}

/** Map a database history row to the frontend API history shape */
export function mapHistoryRow(row) {
  if (!row) return null;
  const base = {
    id: row.id,
    code: row.code,
    type: row.type,
    role: row.role,
    title: row.title,
    dateLabel: row.date_label,
    questionCount: row.question_count,
    participantCount: row.participant_count,
  };
  if (row.score !== null && row.score !== undefined) base.score = row.score;
  if (row.accuracy !== null && row.accuracy !== undefined) base.accuracy = row.accuracy;
  if (row.rank !== null && row.rank !== undefined) base.rank = row.rank;
  if (row.response_count !== null && row.response_count !== undefined) {
    base.responseCount = row.response_count;
  }
  if (row.avg_accuracy !== null && row.avg_accuracy !== undefined) {
    base.avgAccuracy = row.avg_accuracy;
  }
  return base;
}

/** Map a database notification row to the frontend API notification shape */
export function mapNotificationRow(row) {
  if (!row) return null;
  const item = {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    timeLabel: row.time_label,
    unread: Boolean(row.unread),
  };
  if (row.action_code) item.actionCode = row.action_code;
  if (row.action_type) item.actionType = row.action_type;
  return item;
}
