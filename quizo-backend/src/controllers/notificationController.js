import crypto from "node:crypto";
import { mapNotificationRow, query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { readJsonBody, sendJson, toSafeInt } from "../utils/http.js";

const NOTIF_COLS =
  "id, type, title, body, time_label, unread, action_code, action_type";

export const notificationController = {
  async list(_req, res) {
    const { rows } = await query(
      `SELECT ${NOTIF_COLS} FROM notifications ORDER BY created_at DESC LIMIT 50`
    );
    return sendJson(res, 200, rows.map(mapNotificationRow));
  },

  async createReminder(req, res) {
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    const streakDays = toSafeInt(user?.stats?.currentStreakDays ?? body.streakDays, 0, 0, 10000);
    const daysLeft = toSafeInt(user?.stats?.daysUntilExpiry ?? body.daysLeft, 0, 0, 30);

    const { rows: sessionRows } = await query(
      "SELECT COUNT(*)::int AS count FROM sessions WHERE status IN ('live', 'waiting', 'started')"
    );
    const liveCount = sessionRows[0]?.count || 0;

    const defaultTitle =
      streakDays > 0
        ? `Daily Streak Review — ${streakDays} ${streakDays === 1 ? "Day" : "Days"}`
        : "Daily Quiz Reminder";

    const defaultBody =
      streakDays > 0
        ? `Your streak is at ${streakDays} ${streakDays === 1 ? "day" : "days"} (${daysLeft}d left in your 7-day window). ${
            liveCount > 0
              ? `${liveCount} live ${liveCount === 1 ? "session is" : "sessions are"} open to attend now!`
              : "Take part in a quiz today to grow your streak!"
          }`
        : liveCount > 0
          ? `${liveCount} live ${liveCount === 1 ? "session is" : "sessions are"} waiting — attend a quiz today to start your streak!`
          : "Attend or create a quiz today to start your 7-day streak!";

    const id = `n_rem_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const title = String(body.title || defaultTitle).trim();
    const message = String(body.body || defaultBody).trim();
    const type = body.type === "live" || body.type === "score" || body.type === "poll" ? body.type : "system";

    const { rows } = await query(
      `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
       VALUES ($1, $2, $3, $4, 'Just now', TRUE, $5, $6)
       RETURNING ${NOTIF_COLS}`,
      [id, type, title, message, body.actionCode || null, body.actionType || null]
    );

    return sendJson(res, 201, mapNotificationRow(rows[0]));
  },

  async markAllRead(_req, res) {
    await query("UPDATE notifications SET unread = FALSE WHERE unread = TRUE");
    const { rows } = await query(
      `SELECT ${NOTIF_COLS} FROM notifications ORDER BY created_at DESC LIMIT 50`
    );
    return sendJson(res, 200, rows.map(mapNotificationRow));
  },

  async markOneRead(_req, res, params) {
    await query("UPDATE notifications SET unread = FALSE WHERE id = $1", [params.id]);
    const { rows } = await query(
      `SELECT ${NOTIF_COLS} FROM notifications ORDER BY created_at DESC LIMIT 50`
    );
    return sendJson(res, 200, rows.map(mapNotificationRow));
  },
};
