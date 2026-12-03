import { mapUserRow, query } from "../db/pool.js";
import { verifyToken } from "../utils/crypto.js";

const USER_COLS =
  "id, name, email, roll_no, department, avatar_url, stats, created_at";

/**
 * Resolve the authenticated user from Authorization: Bearer <token> against Neon Postgres.
 * Returns { user: null, isAuthenticated: false } when no valid token is attached (no default user fallback).
 */
export async function resolveCurrentUser(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (payload?.sub) {
      const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE id = $1 LIMIT 1`, [
        payload.sub,
      ]);
      if (rows[0]) {
        return { user: mapUserRow(rows[0]), isAuthenticated: true };
      }
    }
  }

  return { user: null, isAuthenticated: false };
}
