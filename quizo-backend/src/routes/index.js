import { authController } from "../controllers/authController.js";
import { userController } from "../controllers/userController.js";
import { sessionController } from "../controllers/sessionController.js";
import { notificationController } from "../controllers/notificationController.js";
import { dailyChallengeController } from "../controllers/dailyChallengeController.js";
import { bookmarkController } from "../controllers/bookmarkController.js";
import { battleController } from "../controllers/battleController.js";
import { rankingController } from "../controllers/rankingController.js";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { HttpError, sendJson } from "../utils/http.js";

/**
 * Declarative REST Route Table for Quizo Backend
 * Supports exact paths and named URL params (:code, :id).
 */
const ROUTES = [
  // Health Check (verifies live Neon Postgres connectivity)
  {
    method: "GET",
    pattern: "/api/health",
    handler: async (_req, res) => {
      const { rows } = await query("SELECT NOW() AS db_time");
      return sendJson(res, 200, {
        status: "ok",
        service: "quizo-backend",
        database: "neon-postgres",
        branch: env.NEON_BRANCH || "production",
        dbTime: rows[0]?.db_time,
        timestamp: new Date().toISOString(),
      });
    },
  },

  // Auth Routes
  { method: "GET", pattern: "/api/auth/session", handler: authController.getSessionState },
  { method: "POST", pattern: "/api/auth/signup", handler: authController.signup },
  { method: "POST", pattern: "/api/auth/login", handler: authController.login },
  { method: "POST", pattern: "/api/auth/firebase", handler: authController.firebaseAuth },
  { method: "POST", pattern: "/api/auth/logout", handler: authController.logout },
  { method: "POST", pattern: "/api/auth/forgot-password", handler: authController.forgotPassword },
  { method: "POST", pattern: "/api/auth/verify-otp", handler: authController.verifyResetOtp },
  { method: "POST", pattern: "/api/auth/reset-password", handler: authController.resetPassword },

  // User Profile Routes
  { method: "GET", pattern: "/api/users/me", handler: userController.getProfile },
  { method: "PATCH", pattern: "/api/users/me", handler: userController.updateProfile },

  // Sessions, Polls, Quizzes & History Routes
  { method: "GET", pattern: "/api/sessions", handler: sessionController.getActiveSessions },
  { method: "POST", pattern: "/api/sessions", handler: sessionController.createSession },
  { method: "DELETE", pattern: "/api/sessions", handler: sessionController.clearActiveSessions },
  { method: "POST", pattern: "/api/sessions/clear", handler: sessionController.clearActiveSessions },
  { method: "POST", pattern: "/api/sessions/topic-knowledge", handler: sessionController.fetchTopicKnowledge },
  { method: "GET", pattern: "/api/sessions/history", handler: sessionController.getHistory },
  { method: "GET", pattern: "/api/sessions/:code", handler: sessionController.getSessionByCode },
  { method: "PATCH", pattern: "/api/sessions/:code", handler: sessionController.updateSession },
  { method: "DELETE", pattern: "/api/sessions/:code", handler: sessionController.deleteSession },
  { method: "POST", pattern: "/api/sessions/:code/join", handler: sessionController.joinSession },
  { method: "POST", pattern: "/api/sessions/:code/start", handler: sessionController.startSession },
  { method: "POST", pattern: "/api/sessions/:code/end", handler: sessionController.endSession },
  { method: "POST", pattern: "/api/sessions/:code/ready", handler: sessionController.updateParticipantReady },
  { method: "POST", pattern: "/api/sessions/:code/vote", handler: sessionController.votePoll },
  { method: "POST", pattern: "/api/sessions/:code/results", handler: sessionController.submitQuizResult },
  { method: "GET", pattern: "/api/sessions/:code/results", handler: sessionController.getLastResult },

  // Notifications Routes
  { method: "GET", pattern: "/api/notifications", handler: notificationController.list },
  { method: "POST", pattern: "/api/notifications/reminder", handler: notificationController.createReminder },
  { method: "POST", pattern: "/api/notifications/read-all", handler: notificationController.markAllRead },
  { method: "POST", pattern: "/api/notifications/:id/read", handler: notificationController.markOneRead },

  // Daily Challenge Routes
  { method: "GET", pattern: "/api/daily-challenge/today", handler: dailyChallengeController.getToday },
  { method: "POST", pattern: "/api/daily-challenge/submit", handler: dailyChallengeController.submitToday },

  // Saved Questions / Bookmarks Routes
  { method: "GET", pattern: "/api/bookmarks", handler: bookmarkController.list },
  { method: "POST", pattern: "/api/bookmarks", handler: bookmarkController.save },
  { method: "DELETE", pattern: "/api/bookmarks/:id", handler: bookmarkController.remove },

  // Real-Time Quiz Battle Routes
  { method: "GET", pattern: "/api/battles", handler: battleController.list },
  { method: "POST", pattern: "/api/battles", handler: battleController.create },
  { method: "GET", pattern: "/api/battles/:code", handler: battleController.getByCode },
  { method: "POST", pattern: "/api/battles/:code/join", handler: battleController.join },
  { method: "POST", pattern: "/api/battles/:code/start", handler: battleController.start },
  { method: "POST", pattern: "/api/battles/:code/answer", handler: battleController.submitAnswer },

  // Global Rankings & Leaderboard Route
  { method: "GET", pattern: "/api/rankings", handler: rankingController.list },
];

function matchPattern(pattern, pathname) {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const patternParts = pattern.split("/");
  const pathParts = cleanPath.split("/");
  if (patternParts.length !== pathParts.length) return null;

  const params = {};
  for (let i = 0; i < patternParts.length; i++) {
    const p = patternParts[i];
    if (p.startsWith(":")) {
      try {
        params[p.slice(1)] = decodeURIComponent(pathParts[i]);
      } catch {
        throw new HttpError(400, "Malformed URL parameter.");
      }
    } else if (p !== pathParts[i]) {
      return null;
    }
  }
  return params;
}

export function resolveRoute(method, pathname) {
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const params = matchPattern(route.pattern, pathname);
    if (params) {
      return { handler: route.handler, params };
    }
  }
  return null;
}
