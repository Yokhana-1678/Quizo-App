import crypto from "node:crypto";
import { mapHistoryRow, mapSessionRow, query, withTransaction } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { generateSessionCode, safeCompareStrings } from "../utils/crypto.js";
import { HttpError, readJsonBody, sendJson, toSafeInt } from "../utils/http.js";
import { recordQuizStreakActivity } from "../utils/streak.js";

const SESSION_COLS =
  "code, type, title, host_name, status, participant_count, timer_seconds, participants, questions, leaderboard, created_at";

function shortId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

function getHostEntry(sessionRow) {
  const rawParticipants = Array.isArray(sessionRow?.participants) ? sessionRow.participants : [];
  return rawParticipants.find((p) => p?.isHost) || null;
}

function isAuthorizedSessionHost(user, providedSecret, sessionRow) {
  const hostEntry = getHostEntry(sessionRow);
  if (!hostEntry) return false;
  if (user?.id && hostEntry.id && user.id === hostEntry.id) return true;
  if (
    user?.email &&
    hostEntry.email &&
    user.email.toLowerCase() === hostEntry.email.toLowerCase()
  ) {
    return true;
  }
  const secret = String(providedSecret || "").trim();
  if (secret && hostEntry.hostSecret && safeCompareStrings(secret, hostEntry.hostSecret)) {
    return true;
  }
  return false;
}

function computeAvgTimeLabel(answers = []) {
  const times = (Array.isArray(answers) ? answers : [])
    .map((a) => Number(a?.timeSpent ?? a?.elapsedSeconds))
    .filter((n) => Number.isFinite(n) && n >= 0);
  if (times.length === 0) return "—";
  const avg = times.reduce((sum, n) => sum + n, 0) / times.length;
  return `${avg.toFixed(1)}s`;
}

export const sessionController = {
  async getActiveSessions(_req, res) {
    const { rows } = await query(
      `SELECT ${SESSION_COLS}
       FROM sessions
       WHERE status <> 'finished'
       ORDER BY created_at DESC
       LIMIT 30`
    );
    return sendJson(res, 200, rows.map(mapSessionRow));
  },

  async clearActiveSessions(req, res) {
    const body = await readJsonBody(req).catch(() => ({}));
    const { user } = await resolveCurrentUser(req);
    const hostSecrets =
      body.hostSecrets && typeof body.hostSecrets === "object" ? body.hostSecrets : {};

    if (!user?.id && Object.keys(hostSecrets).length === 0) {
      throw new HttpError(401, "Sign in as the host to clear your active sessions.");
    }

    const { rows } = await query(`SELECT ${SESSION_COLS} FROM sessions`);
    const deletableCodes = rows
      .filter((row) => isAuthorizedSessionHost(user, hostSecrets[row.code], row))
      .map((row) => row.code);

    if (deletableCodes.length === 0) {
      return sendJson(res, 200, { cleared: 0 });
    }

    const { rowCount } = await query("DELETE FROM sessions WHERE code = ANY($1::text[])", [
      deletableCodes,
    ]);
    return sendJson(res, 200, { cleared: rowCount || 0 });
  },

  async deleteSession(req, res, params, searchParams) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }
    const body = await readJsonBody(req).catch(() => ({}));
    const { user } = await resolveCurrentUser(req);
    const providedSecret = String(
      body.hostSecret || searchParams?.get("hostSecret") || ""
    ).trim();

    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      return sendJson(res, 200, { deleted: false, code: cleaned });
    }
    if (!isAuthorizedSessionHost(user, providedSecret, rows[0])) {
      throw new HttpError(403, "Only the host can delete this session.");
    }

    const { rowCount } = await query("DELETE FROM sessions WHERE code = $1", [cleaned]);
    return sendJson(res, 200, { deleted: (rowCount || 0) > 0, code: cleaned });
  },

  async updateSession(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }

    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    const title = String(body.title || "").trim();
    const questions = Array.isArray(body.questions) ? body.questions : [];
    const regenerateCode = Boolean(body.regenerateCode);

    if (!title) {
      throw new HttpError(400, "Session title is required.");
    }
    if (questions.length === 0) {
      throw new HttpError(400, "At least one question is required.");
    }

    const { rows: existingRows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!existingRows[0]) {
      throw new HttpError(404, `No live room found for code ${cleaned}.`);
    }

    const existing = existingRows[0];
    if (!isAuthorizedSessionHost(user, body.hostSecret, existing)) {
      throw new HttpError(403, "Only the host can edit this session.");
    }

    const type = body.type === "poll" ? "poll" : body.type === "quiz" ? "quiz" : existing.type;
    const timerSeconds = toSafeInt(questions[0]?.timer, existing.timer_seconds || 30, 5, 300);

    const updatedRow = await withTransaction(async (client) => {
      let targetCode = cleaned;
      let nextStatus = existing.status;
      let nextLeaderboard = existing.leaderboard || [];
      if (regenerateCode) {
        if (existing.status === "finished") {
          nextStatus = type === "quiz" ? "waiting" : "live";
          nextLeaderboard = [];
        }
        let savedRow = null;
        for (let attempt = 0; attempt < 10; attempt++) {
          targetCode = generateSessionCode();
          try {
            const { rows } = await client.query(
              `UPDATE sessions
               SET code = $1,
                   type = $2,
                   title = $3,
                   status = $4,
                   timer_seconds = $5,
                   questions = $6::jsonb,
                   leaderboard = $7::jsonb,
                   created_at = NOW()
               WHERE code = $8
               RETURNING ${SESSION_COLS}`,
              [
                targetCode,
                type,
                title,
                nextStatus,
                timerSeconds,
                JSON.stringify(questions),
                JSON.stringify(nextLeaderboard),
                cleaned,
              ]
            );
            savedRow = rows[0];
            break;
          } catch (err) {
            if (err?.code !== "23505") throw err;
          }
        }
        if (!savedRow) {
          throw new HttpError(500, "Could not generate a unique room code. Please retry.");
        }
        await client.query(
          `UPDATE session_history SET code = $1, title = $2, question_count = $3 WHERE code = $4`,
          [targetCode, title, questions.length, cleaned]
        );
        await client.query(`UPDATE quiz_results SET code = $1, title = $2 WHERE code = $3`, [
          targetCode,
          title,
          cleaned,
        ]);
        await client.query(`UPDATE notifications SET action_code = $1 WHERE action_code = $2`, [
          targetCode,
          cleaned,
        ]);
        return savedRow;
      }

      const { rows } = await client.query(
        `UPDATE sessions
         SET type = $1,
             title = $2,
             timer_seconds = $3,
             questions = $4::jsonb,
             created_at = NOW()
         WHERE code = $5
         RETURNING ${SESSION_COLS}`,
        [type, title, timerSeconds, JSON.stringify(questions), cleaned]
      );
      await client.query(
        `UPDATE session_history SET title = $1, question_count = $2 WHERE code = $3`,
        [title, questions.length, cleaned]
      );
      return rows[0];
    });

    return sendJson(res, 200, mapSessionRow(updatedRow));
  },

  async getHistory(_req, res) {
    const { rows } = await query(
      `SELECT id, code, type, role, title, date_label, question_count, participant_count,
              score, accuracy, rank, response_count, avg_accuracy
       FROM session_history
       ORDER BY created_at DESC
       LIMIT 50`
    );
    return sendJson(res, 200, rows.map(mapHistoryRow));
  },

  async getSessionByCode(_req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(
        404,
        `No live room found for code ${cleaned || "—"}. Check the 6-digit session code and try again.`
      );
    }
    return sendJson(res, 200, mapSessionRow(rows[0]));
  },

  async createSession(req, res) {
    const body = await readJsonBody(req);
    const title = String(body.title || "").trim();
    const type = body.type === "poll" ? "poll" : "quiz";
    const questions = Array.isArray(body.questions) ? body.questions : [];

    if (!title) {
      throw new HttpError(400, "Session title is required.");
    }
    if (questions.length === 0) {
      throw new HttpError(400, "At least one question is required.");
    }

    const { user } = await resolveCurrentUser(req);
    const hostName = user?.name || String(body.hostName || "").trim() || "Host";
    const hostId = user?.id || shortId("host");
    const hostEmail = (user?.email || String(body.hostEmail || "").trim()).toLowerCase();
    const hostRoll = user?.rollNo || "";
    const hostAvatar = user?.avatarUrl || "";
    const hostSecret = crypto.randomBytes(16).toString("hex");
    const startImmediately = Boolean(body.startImmediately);
    const initialStatus = type === "quiz" ? (startImmediately ? "started" : "waiting") : "live";

    const participants = [
      {
        id: hostId,
        name: hostName,
        email: hostEmail,
        rollNo: hostRoll,
        avatarUrl: hostAvatar,
        ready: true,
        isHost: true,
        hostSecret,
        joinedAt: new Date().toISOString(),
      },
    ];
    const timerSeconds = toSafeInt(questions[0]?.timer, 30, 5, 300);

    let createdRow = null;
    let code = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      code = generateSessionCode();
      try {
        const { rows } = await query(
          `INSERT INTO sessions
             (code, type, title, host_name, status, participant_count, timer_seconds, participants, questions, leaderboard)
           VALUES ($1, $2, $3, $4, $5, 1, $6, $7::jsonb, $8::jsonb, '[]'::jsonb)
           RETURNING ${SESSION_COLS}`,
          [
            code,
            type,
            title,
            hostName,
            initialStatus,
            timerSeconds,
            JSON.stringify(participants),
            JSON.stringify(questions),
          ]
        );
        createdRow = rows[0];
        break;
      } catch (err) {
        if (err?.code !== "23505") throw err;
      }
    }
    if (!createdRow) {
      throw new HttpError(500, "Could not generate a unique room code. Please retry.");
    }

    if (user?.id) {
      const { daysUntilExpiry: _d, streakStatus: _s, ...rawStats } = user.stats || {};
      const nextStats = {
        ...rawStats,
        sessionsHosted: (rawStats.sessionsHosted || 0) + 1,
      };
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    await query(
      `INSERT INTO session_history
         (id, code, type, role, title, date_label, question_count, participant_count, response_count, avg_accuracy)
       VALUES ($1, $2, $3, 'hosted', $4, 'Today', $5, 1, $6, $7)`,
      [
        shortId("h"),
        code,
        type,
        title,
        questions.length,
        type === "poll" ? 0 : null,
        type === "quiz" ? 0 : null,
      ]
    );

    const formattedCode = `${code.slice(0, 3)} ${code.slice(3, 6)}`;
    const notifTitle =
      initialStatus === "waiting" ? `${title} Lobby Open` : `${title} is Live`;
    await query(
      `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
       VALUES ($1, $2, $3, $4, 'Just now', TRUE, $5, $6)`,
      [
        shortId("n"),
        type === "poll" ? "poll" : "live",
        notifTitle,
        `${hostName} created room ${formattedCode}. Tap to open the lobby.`,
        code,
        type,
      ]
    );

    return sendJson(res, 201, {
      ...mapSessionRow(createdRow),
      hostSecret,
    });
  },

  async joinSession(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

    const { updatedRow, participantId, sessionTitle, sessionType } = await withTransaction(
      async (client) => {
        const { rows } = await client.query(
          `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 FOR UPDATE`,
          [cleaned]
        );
        if (!rows[0]) {
          throw new HttpError(
            404,
            `No live room found for code ${cleaned || "—"}. Check the 6-digit session code and try again.`
          );
        }
        if (rows[0].status === "finished") {
          throw new HttpError(400, "This session has already finished.");
        }

        const displayName = String(body.name || "").trim() || user?.name || "Participant";
        const displayRoll = String(body.rollNo || "").trim() || user?.rollNo || "";
        const displayEmail = (user?.email || "").toLowerCase();
        const displayAvatar = user?.avatarUrl || String(body.avatarUrl || "").trim();
        const requestedId = String(body.participantId || "").trim();

        const participants = Array.isArray(rows[0].participants) ? [...rows[0].participants] : [];
        const callerIsHost = isAuthorizedSessionHost(user, body.hostSecret, rows[0]);

        let existingIdx = -1;
        if (callerIsHost) {
          existingIdx = participants.findIndex((p) => p?.isHost);
        } else {
          existingIdx = participants.findIndex(
            (p) =>
              !p?.isHost &&
              ((user?.id && p?.id === user.id) || (requestedId && p?.id === requestedId))
          );
        }

        let nextParticipantId;
        if (existingIdx >= 0) {
          const existing = participants[existingIdx];
          nextParticipantId = existing.id;
          participants[existingIdx] = {
            ...existing,
            name: existing.isHost ? existing.name : displayName || existing.name,
            rollNo: displayRoll || existing.rollNo || "",
            avatarUrl: displayAvatar || existing.avatarUrl || "",
            // Never overwrite an existing participant's (especially host's) email
            email: existing.email || displayEmail || "",
          };
        } else {
          const hostEntry = getHostEntry(rows[0]);
          const safeRequestedId =
            requestedId && requestedId !== hostEntry?.id ? requestedId : "";
          nextParticipantId = user?.id || safeRequestedId || shortId("p");
          participants.push({
            id: nextParticipantId,
            name: displayName,
            email: displayEmail,
            rollNo: displayRoll,
            avatarUrl: displayAvatar,
            ready: true,
            isHost: false,
            joinedAt: new Date().toISOString(),
          });
        }

        participants.sort((a, b) => Number(Boolean(b?.isHost)) - Number(Boolean(a?.isHost)));
        const nextCount = participants.length;

        const updated = await client.query(
          `UPDATE sessions
           SET participants = $1::jsonb, participant_count = $2
           WHERE code = $3
           RETURNING ${SESSION_COLS}`,
          [JSON.stringify(participants), nextCount, cleaned]
        );
        return {
          updatedRow: updated.rows[0],
          participantId: nextParticipantId,
          sessionTitle: rows[0].title,
          sessionType: rows[0].type,
        };
      }
    );

    if (user?.id) {
      const { daysUntilExpiry: _d, streakStatus: _s, ...rawStats } = user.stats || {};
      const nextStats = recordQuizStreakActivity(rawStats);
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);

      if (nextStats.dailyReminder?.enabled && nextStats.dailyReminder?.quizAlerts !== false) {
        await query(
          `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
           VALUES ($1, 'live', $2, $3, 'Just now', TRUE, $4, $5)`,
          [
            shortId("n_join"),
            `Attending — ${sessionTitle}`,
            `Joined room ${cleaned}. Your streak is now ${nextStats.currentStreakDays} ${
              nextStats.currentStreakDays === 1 ? "day" : "days"
            }!`,
            cleaned,
            sessionType,
          ]
        );
      }
    }

    return sendJson(res, 200, {
      ...mapSessionRow(updatedRow),
      participantId,
    });
  },

  async startSession(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }

    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, `No live room found for code ${cleaned}.`);
    }
    if (rows[0].type !== "quiz") {
      throw new HttpError(400, "Only quiz sessions can be started from the waiting lobby.");
    }
    if (rows[0].status === "finished") {
      throw new HttpError(400, "This quiz session has already finished.");
    }

    if (!isAuthorizedSessionHost(user, body.hostSecret, rows[0])) {
      throw new HttpError(403, "Only the host can start this quiz session.");
    }

    const updated = await query(
      `UPDATE sessions
       SET status = 'started'
       WHERE code = $1 AND status <> 'finished'
       RETURNING ${SESSION_COLS}`,
      [cleaned]
    );

    return sendJson(res, 200, mapSessionRow(updated.rows[0] || rows[0]));
  },

  async endSession(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }

    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, `No live room found for code ${cleaned}.`);
    }

    if (!isAuthorizedSessionHost(user, body.hostSecret, rows[0])) {
      throw new HttpError(403, "Only the host can end this quiz session.");
    }

    const updated = await query(
      `UPDATE sessions
       SET status = 'finished'
       WHERE code = $1
       RETURNING ${SESSION_COLS}`,
      [cleaned]
    );

    return sendJson(res, 200, mapSessionRow(updated.rows[0]));
  },

  async updateParticipantReady(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }

    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    const ready = Boolean(body.ready);
    const targetId = String(user?.id || body.participantId || "").trim();

    const updatedRow = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 FOR UPDATE`,
        [cleaned]
      );
      if (!rows[0]) {
        throw new HttpError(404, `No live room found for code ${cleaned}.`);
      }

      const participants = Array.isArray(rows[0].participants) ? [...rows[0].participants] : [];
      const callerIsHost = isAuthorizedSessionHost(user, body.hostSecret, rows[0]);
      const idx = participants.findIndex((p) => {
        if (!targetId || p?.id !== targetId) return false;
        if (p?.isHost && !callerIsHost) return false;
        return true;
      });
      if (idx >= 0) {
        participants[idx] = { ...participants[idx], ready };
        const updated = await client.query(
          `UPDATE sessions
           SET participants = $1::jsonb
           WHERE code = $2
           RETURNING ${SESSION_COLS}`,
          [JSON.stringify(participants), cleaned]
        );
        return updated.rows[0];
      }
      return rows[0];
    });

    return sendJson(res, 200, mapSessionRow(updatedRow));
  },

  async votePoll(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { questionId, optionId } = body;
    const { user } = await resolveCurrentUser(req);
    const voterKey = String(user?.id || body.participantId || "").trim();

    const updatedRow = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 AND type = 'poll' FOR UPDATE`,
        [cleaned]
      );
      if (!rows[0]) {
        throw new HttpError(404, "Live poll session not found.");
      }

      const session = rows[0];
      let voted = false;
      let duplicateVote = false;
      const nextQuestions = (session.questions || []).map((q) => {
        if (q.id !== questionId) return q;
        const votedBy = Array.isArray(q.votedBy) ? [...q.votedBy] : [];
        if (voterKey && votedBy.includes(voterKey)) {
          duplicateVote = true;
          return q;
        }
        const nextOptions = (q.options || []).map((opt) => {
          if (opt.id === optionId) {
            voted = true;
            return { ...opt, votes: (opt.votes || 0) + 1 };
          }
          return opt;
        });
        if (voted && voterKey) votedBy.push(voterKey);
        return { ...q, options: nextOptions, ...(voterKey ? { votedBy } : {}) };
      });

      if (duplicateVote) {
        return session;
      }
      if (!voted) {
        throw new HttpError(400, "Invalid poll question or option.");
      }

      const totalVotes = nextQuestions.reduce(
        (maxQ, q) =>
          Math.max(
            maxQ,
            (q.options || []).reduce((sum, opt) => sum + Number(opt.votes || 0), 0)
          ),
        0
      );
      const nextCount = Math.max(Number(session.participant_count || 1), totalVotes);

      const updated = await client.query(
        `UPDATE sessions
         SET questions = $1::jsonb, participant_count = $2
         WHERE code = $3
         RETURNING ${SESSION_COLS}`,
        [JSON.stringify(nextQuestions), nextCount, cleaned]
      );
      return updated.rows[0];
    });

    if (user?.id) {
      const { daysUntilExpiry: _d, streakStatus: _s, ...rawStats } = user.stats || {};
      const nextStats = recordQuizStreakActivity(rawStats);
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    return sendJson(res, 200, mapSessionRow(updatedRow));
  },

  async submitQuizResult(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
    }
    const body = await readJsonBody(req);
    const score = toSafeInt(body.score, 0, 0, 1_000_000);
    const accuracy = toSafeInt(body.accuracy, 0, 0, 100);
    const maxStreak = toSafeInt(body.maxStreak, 0, 0, 1000);
    const answers = Array.isArray(body.answers) ? body.answers : [];

    const { user } = await resolveCurrentUser(req);
    const playerName = String(body.playerName || user?.name || "").trim() || "Participant";
    const playerId = String(body.participantId || user?.id || "").trim() || shortId("p");
    const playerRoll = String(body.rollNo || user?.rollNo || "").trim();
    const playerAvatar = String(body.avatarUrl || user?.avatarUrl || "").trim();
    const avgTime = computeAvgTimeLabel(answers);

    const { board, rank, targetCode, targetTitle, questionCount } = await withTransaction(
      async (client) => {
        const { rows } = await client.query(
          `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 FOR UPDATE`,
          [cleaned]
        );
        if (!rows[0]) {
          throw new HttpError(404, `No live quiz session found for code ${cleaned}.`);
        }
        const sessionRow = rows[0];
        if (sessionRow.type !== "quiz") {
          throw new HttpError(400, "Results can only be submitted for quiz sessions.");
        }
        if (sessionRow.status === "waiting") {
          throw new HttpError(400, "Wait for the host to start this quiz before submitting.");
        }

        const existingBoard = Array.isArray(sessionRow.leaderboard) ? sessionRow.leaderboard : [];
        const baseBoard = existingBoard
          .filter((r) => r && r.id !== playerId)
          .map((r) => ({ ...r, isCurrentUser: false }));

        const nextBoard = [
          ...baseBoard,
          {
            id: playerId,
            name: playerName,
            rollNo: playerRoll,
            avatarUrl: playerAvatar,
            score,
            accuracy,
            avgTime,
            streak: maxStreak,
            submittedAt: new Date().toISOString(),
            isCurrentUser: true,
          },
        ].sort((a, b) => b.score - a.score || b.accuracy - a.accuracy);

        const nextRank = nextBoard.findIndex((r) => r.id === playerId) + 1;
        const storedBoard = nextBoard.map((row) => ({
          id: row.id,
          name: row.name,
          rollNo: row.rollNo || "",
          avatarUrl: row.avatarUrl || "",
          score: row.score,
          accuracy: row.accuracy,
          avgTime: row.avgTime,
          streak: row.streak,
          submittedAt: row.submittedAt || null,
        }));

        await client.query("UPDATE sessions SET leaderboard = $1::jsonb WHERE code = $2", [
          JSON.stringify(storedBoard),
          sessionRow.code,
        ]);

        await client.query(
          `INSERT INTO quiz_results
             (code, title, score, accuracy, max_streak, rank, total_participants, leaderboard, answers, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, NOW())
           ON CONFLICT (code)
           DO UPDATE SET
             title = EXCLUDED.title,
             score = EXCLUDED.score,
             accuracy = EXCLUDED.accuracy,
             max_streak = EXCLUDED.max_streak,
             rank = EXCLUDED.rank,
             total_participants = EXCLUDED.total_participants,
             leaderboard = EXCLUDED.leaderboard,
             answers = EXCLUDED.answers,
             created_at = NOW()`,
          [
            sessionRow.code,
            sessionRow.title || "Quiz Session",
            score,
            accuracy,
            maxStreak,
            nextRank,
            storedBoard.length,
            JSON.stringify(storedBoard),
            JSON.stringify(answers),
          ]
        );

        const avgBoardAccuracy = storedBoard.length
          ? Math.round(
              storedBoard.reduce((acc, row) => acc + Number(row.accuracy || 0), 0) /
                storedBoard.length
            )
          : accuracy;
        await client.query(
          `UPDATE session_history
           SET participant_count = GREATEST(participant_count, $1), avg_accuracy = $2
           WHERE code = $3 AND role = 'hosted'`,
          [storedBoard.length, avgBoardAccuracy, sessionRow.code]
        );

        return {
          board: nextBoard,
          rank: nextRank,
          targetCode: sessionRow.code,
          targetTitle: sessionRow.title || "Quiz Session",
          questionCount: Array.isArray(sessionRow.questions)
            ? sessionRow.questions.length
            : answers.length || 1,
        };
      }
    );

    if (user?.id) {
      const { daysUntilExpiry: _d, streakStatus: _s, ...rawStats } = user.stats || {};
      const withStreak = recordQuizStreakActivity(rawStats);
      const prevCount = Number(
        withStreak.accuracyCount ??
          (Number(withStreak.sessionsJoined || 0) + Number(withStreak.dailyChallengesCompleted || 0))
      );
      const prevSum = Number(withStreak.accuracySum ?? prevCount * Number(withStreak.avgAccuracy || 0));
      const nextCount = prevCount + 1;
      const nextSum = prevSum + accuracy;

      const nextStats = {
        ...withStreak,
        sessionsJoined: (withStreak.sessionsJoined || 0) + 1,
        lastScore: score,
        lastRank: rank,
        avgAccuracy: Math.round(nextSum / nextCount),
        accuracySum: nextSum,
        accuracyCount: nextCount,
        bestStreak: Math.max(withStreak.bestStreak || 0, maxStreak),
      };
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    await query(
      `INSERT INTO session_history
         (id, code, type, role, title, date_label, question_count, participant_count, score, accuracy, rank)
       VALUES ($1, $2, 'quiz', 'joined', $3, 'Just now', $4, $5, $6, $7, $8)`,
      [
        shortId("h"),
        targetCode,
        targetTitle,
        questionCount,
        board.length,
        score,
        accuracy,
        rank,
      ]
    );

    await query(
      `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
       VALUES ($1, 'score', $2, $3, 'Just now', TRUE, $4, 'results')`,
      [
        shortId("n"),
        `Completed — ${targetTitle}`,
        `You scored ${score} pts (${accuracy}% accuracy) and ranked #${rank}.`,
        targetCode,
      ]
    );

    return sendJson(res, 200, {
      code: targetCode,
      title: targetTitle,
      participantId: playerId,
      score,
      accuracy,
      maxStreak,
      rank,
      totalParticipants: board.length,
      leaderboard: board,
      answers,
    });
  },

  async getLastResult(req, res, params, searchParams) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(404, "No quiz results found for this session yet.");
    }

    const [{ user }, resultRes, sessionRes] = await Promise.all([
      resolveCurrentUser(req),
      query(
        `SELECT code, title, score, accuracy, max_streak, rank, total_participants, leaderboard, answers
         FROM quiz_results
         WHERE code = $1
         LIMIT 1`,
        [cleaned]
      ),
      query(`SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`, [cleaned]),
    ]);

    const r = resultRes.rows[0];
    const session = sessionRes.rows[0] ? mapSessionRow(sessionRes.rows[0]) : null;

    if (!r && !session) {
      throw new HttpError(404, "No quiz results found for this session yet.");
    }

    const targetPlayerId = String(searchParams?.get("participantId") || user?.id || "").trim();
    const sessionBoard = Array.isArray(session?.leaderboard) ? session.leaderboard : [];
    const resultBoard = Array.isArray(r?.leaderboard) ? r.leaderboard : [];
    const rawBoard = sessionBoard.length >= resultBoard.length ? sessionBoard : resultBoard;

    const mergedBoard = rawBoard.map((entry) => ({
      ...entry,
      isCurrentUser: Boolean(targetPlayerId && entry?.id === targetPlayerId),
    }));

    const myIdx = targetPlayerId
      ? mergedBoard.findIndex((entry) => entry?.id === targetPlayerId)
      : -1;
    const myEntry = myIdx >= 0 ? mergedBoard[myIdx] : null;
    const joinedPlayersCount = (session?.participants || []).filter((p) => !p?.isHost).length;

    return sendJson(res, 200, {
      code: r?.code || session.code,
      title: r?.title || session.title,
      hostName: session?.hostName || "",
      hostId: session?.hostId || "",
      hostEmail: session?.hostEmail || "",
      sessionStatus: session?.status || "finished",
      score: myEntry ? Number(myEntry.score ?? 0) : r?.score ?? 0,
      accuracy: myEntry ? Number(myEntry.accuracy ?? 0) : r?.accuracy ?? 0,
      maxStreak: myEntry ? Number(myEntry.streak ?? 0) : r?.max_streak ?? 0,
      rank: myEntry ? myIdx + 1 : r?.rank ?? 0,
      totalParticipants: mergedBoard.length || r?.total_participants || 0,
      joinedPlayersCount,
      leaderboard: mergedBoard,
      answers: r?.answers || [],
    });
  },

  async fetchTopicKnowledge(req, res) {
    const body = await readJsonBody(req);
    const topic = String(body.topic || "").trim();
    if (topic.length < 2) {
      throw new HttpError(400, "Enter a topic with at least 2 characters.");
    }

    const headers = { "User-Agent": "QuizoApp/1.0 (https://quizo-app-live.netlify.app)" };
    const fetchWithTimeout = async (url, timeoutMs = 4500) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(url, { headers, signal: controller.signal });
        if (!resp.ok) return null;
        return await resp.json();
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        topic
      )}&srlimit=5&utf8=1&format=json`;
      const searchData = await fetchWithTimeout(searchUrl);
      const hits = searchData?.query?.search || [];
      if (hits.length === 0) {
        return sendJson(res, 200, { found: false, topic, title: topic, text: "", relatedTopics: [] });
      }

      // Fetch full clean extracts for the top 2 matching Wikipedia articles for rich factual variety
      const topTitles = hits.slice(0, 2).map((h) => h.title);
      const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages&explaintext=1&exchars=7500&pithumbsize=640&titles=${encodeURIComponent(
        topTitles.join("|")
      )}&redirects=1&format=json`;
      const extractData = await fetchWithTimeout(extractUrl);
      const pages = Object.values(extractData?.query?.pages || {}).filter((p) => p && !p.missing);

      const primary =
        pages.find((p) => p.title.toLowerCase() === topTitles[0].toLowerCase()) || pages[0];
      const combinedText = pages
        .map((p) => String(p.extract || "").trim())
        .filter(Boolean)
        .join("\n\n");

      // Extract clean section headings & related search titles for poll options and distractors
      const headingMatches = combinedText.match(/^==\s*([^=]{3,42})\s*==$/gm) || [];
      const sectionTopics = headingMatches
        .map((h) => h.replace(/^==\s*|\s*==$/g, "").trim())
        .filter(
          (h) =>
            !/^(see also|references|external links|notes|further reading|bibliography|sources|gallery)$/i.test(
              h
            )
        );

      const relatedTopics = Array.from(
        new Set([
          ...sectionTopics,
          ...hits.slice(1).map((h) => h.title),
        ])
      ).slice(0, 12);

      // Clean out MediaWiki "== Heading ==" markers so question generator reads crisp sentences
      const cleanKnowledgeText = combinedText
        .replace(/^={2,}\s*[^=\n]+\s*={2,}$/gm, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      return sendJson(res, 200, {
        found: cleanKnowledgeText.length >= 80,
        topic,
        title: primary?.title || topic,
        text: cleanKnowledgeText,
        imageUrl: primary?.thumbnail?.source || "",
        relatedTopics,
      });
    } catch {
      return sendJson(res, 200, { found: false, topic, title: topic, text: "", relatedTopics: [] });
    }
  },
};
