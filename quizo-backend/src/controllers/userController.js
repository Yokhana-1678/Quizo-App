import { mapUserRow, query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { HttpError, readJsonBody, sendJson } from "../utils/http.js";

const USER_COLS =
  "id, name, email, roll_no, department, avatar_url, stats, created_at";

export const userController = {
  async getProfile(req, res) {
    const { user } = await resolveCurrentUser(req);
    if (!user) {
      return sendJson(res, 200, {
        id: "",
        name: "",
        email: "",
        rollNo: "",
        department: "",
        avatarUrl: "",
        stats: {
          sessionsJoined: 0,
          sessionsHosted: 0,
          avgAccuracy: 0,
          lastScore: 0,
          lastRank: 0,
          bestStreak: 0,
          currentStreakDays: 0,
          longestStreakDays: 0,
          lastQuizActivityAt: null,
          daysUntilExpiry: 0,
          streakStatus: "inactive",
          dailyReminder: {
            enabled: false,
            time: "09:00",
            streakAlerts: true,
            quizAlerts: true,
          },
        },
      });
    }
    return sendJson(res, 200, user);
  },

  async updateProfile(req, res) {
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    if (!user) {
      throw new HttpError(401, "Please log in to update your profile.");
    }

    const nextName = typeof body.name === "string" ? body.name.trim() : user.name;
    if (typeof body.name === "string" && nextName.length < 2) {
      throw new HttpError(400, "Display name must be at least 2 characters.");
    }
    const nextRollNo = typeof body.rollNo === "string" ? body.rollNo.trim() : user.rollNo;
    const nextDept =
      typeof body.department === "string" ? body.department.trim() : user.department;
    let nextAvatar = user.avatarUrl;
    if (typeof body.avatarUrl === "string") {
      const candidate = body.avatarUrl.trim();
      if (
        candidate &&
        !/^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(candidate)
      ) {
        throw new HttpError(400, "Invalid avatar image URL.");
      }
      if (candidate.length > 500_000) {
        throw new HttpError(400, "Avatar image is too large.");
      }
      nextAvatar = candidate;
    }

    const { daysUntilExpiry: _d, streakStatus: _s, ...persistedStats } = user.stats || {};
    let nextStats = persistedStats;
    if (body.dailyReminder && typeof body.dailyReminder === "object") {
      const prevRem = nextStats.dailyReminder || {};
      nextStats = {
        ...nextStats,
        dailyReminder: {
          enabled:
            typeof body.dailyReminder.enabled === "boolean"
              ? body.dailyReminder.enabled
              : Boolean(prevRem.enabled),
          time:
            typeof body.dailyReminder.time === "string" &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(body.dailyReminder.time)
              ? body.dailyReminder.time
              : prevRem.time || "09:00",
          streakAlerts:
            typeof body.dailyReminder.streakAlerts === "boolean"
              ? body.dailyReminder.streakAlerts
              : prevRem.streakAlerts !== false,
          quizAlerts:
            typeof body.dailyReminder.quizAlerts === "boolean"
              ? body.dailyReminder.quizAlerts
              : prevRem.quizAlerts !== false,
        },
      };
    }

    const { rows } = await query(
      `UPDATE users
       SET name = $1, roll_no = $2, department = $3, avatar_url = $4, stats = $5::jsonb
       WHERE id = $6
       RETURNING ${USER_COLS}`,
      [nextName, nextRollNo, nextDept, nextAvatar, JSON.stringify(nextStats), user.id]
    );

    return sendJson(res, 200, mapUserRow(rows[0]));
  },
};
