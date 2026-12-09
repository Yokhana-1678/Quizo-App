import { query } from "../db/pool.js";
import { sendJson } from "../utils/http.js";
import { computeLiveStreak } from "../utils/streak.js";

export const rankingController = {
  async list(_req, res) {
    const { rows: userRows } = await query(
      `SELECT id, name, department, stats, created_at
       FROM users`
    );

    const { rows: battleRows } = await query(
      "SELECT winner_name, players FROM quiz_battles WHERE status = 'finished'"
    );
    const battleWinsById = new Map();
    const battleWinsByName = new Map();
    for (const r of battleRows) {
      const players = Array.isArray(r.players) ? r.players : [];
      const sorted = [...players].sort((a, b) => (b.score || 0) - (a.score || 0));
      const winnerId = sorted[0]?.id;
      if (winnerId) {
        battleWinsById.set(winnerId, (battleWinsById.get(winnerId) || 0) + 1);
      } else if (r.winner_name) {
        const key = String(r.winner_name || "").toLowerCase();
        battleWinsByName.set(key, (battleWinsByName.get(key) || 0) + 1);
      }
    }

    const rankings = userRows
      .map((u) => {
        const stats = u.stats || {};
        const liveStreak = computeLiveStreak(stats);
        const lastScore = Number(stats.lastScore || 0);
        const bonusPoints = Number(stats.bonusPoints || 0);
        const sessionsJoined = Number(stats.sessionsJoined || 0);
        const dailyCompleted = Number(stats.dailyChallengesCompleted || 0);
        const battleWins =
          (battleWinsById.get(u.id) || 0) +
          (battleWinsByName.get(String(u.name || "").toLowerCase()) || 0);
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
      .slice(0, 100)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return sendJson(res, 200, rankings);
  },
};
