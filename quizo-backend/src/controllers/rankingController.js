import { query } from "../db/pool.js";
import { sendJson } from "../utils/http.js";
import { computeLiveStreak } from "../utils/streak.js";

export const rankingController = {
  async list(_req, res) {
    const { rows: userRows } = await query(
      `SELECT id, name, department, stats, created_at
       FROM users
       ORDER BY created_at ASC
       LIMIT 100`
    );

    const { rows: battleRows } = await query(
      "SELECT winner_name FROM quiz_battles WHERE status = 'finished' AND winner_name <> ''"
    );
    const battleWinsByName = new Map();
    for (const r of battleRows) {
      const key = String(r.winner_name || "").toLowerCase();
      battleWinsByName.set(key, (battleWinsByName.get(key) || 0) + 1);
    }

    const rankings = userRows
      .map((u) => {
        const stats = u.stats || {};
        const liveStreak = computeLiveStreak(stats);
        const lastScore = Number(stats.lastScore || 0);
        const bonusPoints = Number(stats.bonusPoints || 0);
        const sessionsJoined = Number(stats.sessionsJoined || 0);
        const dailyCompleted = Number(stats.dailyChallengesCompleted || 0);
        const battleWins = battleWinsByName.get(String(u.name || "").toLowerCase()) || 0;
        const totalPoints = lastScore + bonusPoints + battleWins * 200;

        return {
          id: u.id,
          name: u.name,
          department: u.department || "Student",
          totalPoints,
          bonusPoints,
          lastScore,
          avgAccuracy: Number(stats.avgAccuracy || 0),
          sessionsJoined,
          dailyCompleted,
          battleWins,
          currentStreakDays: liveStreak.currentStreakDays,
          badgeCount: Array.isArray(stats.badges) ? stats.badges.length : 0,
        };
      })
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.currentStreakDays !== a.currentStreakDays) {
          return b.currentStreakDays - a.currentStreakDays;
        }
        return b.avgAccuracy - a.avgAccuracy;
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return sendJson(res, 200, rankings);
  },
};
