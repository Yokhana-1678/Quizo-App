import { mapHistoryRow, mapSessionRow, query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { generateSessionCode } from "../utils/crypto.js";
import { HttpError, readJsonBody, sendJson } from "../utils/http.js";
import { recordQuizStreakActivity } from "../utils/streak.js";

const SESSION_COLS =
  "code, type, title, host_name, status, participant_count, timer_seconds, participants, questions, leaderboard, created_at";

export const sessionController = {
  async getActiveSessions(_req, res) {
    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions ORDER BY created_at DESC LIMIT 30`
    );
    return sendJson(res, 200, rows.map(mapSessionRow));
  },

  async clearActiveSessions(_req, res) {
    const { rowCount } = await query("DELETE FROM sessions");
    return sendJson(res, 200, { cleared: rowCount || 0 });
  },

  async deleteSession(_req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(400, "Valid session code is required.");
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
    const type = body.type === "poll" ? "poll" : body.type === "quiz" ? "quiz" : existing.type;
    const timerSeconds = Number(questions[0]?.timer || existing.timer_seconds || 30);

    let targetCode = cleaned;
    if (regenerateCode) {
      const { rows: codeRows } = await query("SELECT code FROM sessions");
      const existingCodes = new Set(codeRows.map((r) => r.code));
      targetCode = generateSessionCode(existingCodes);
    }

    const { rows } = await query(
      `UPDATE sessions
       SET code = $1,
           type = $2,
           title = $3,
           timer_seconds = $4,
           questions = $5::jsonb,
           created_at = NOW()
       WHERE code = $6
       RETURNING ${SESSION_COLS}`,
      [targetCode, type, title, timerSeconds, JSON.stringify(questions), cleaned]
    );

    await query(
      `UPDATE session_history
       SET code = $1, title = $2, question_count = $3
       WHERE code = $4`,
      [targetCode, title, questions.length, cleaned]
    );

    return sendJson(res, 200, mapSessionRow(rows[0]));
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
    const hostId = user?.id || `host_${Date.now()}`;
    const hostRoll = user?.rollNo || "";
    const { rows: codeRows } = await query("SELECT code FROM sessions");
    const existingCodes = new Set(codeRows.map((r) => r.code));
    const code = generateSessionCode(existingCodes);

    const participants = [
      {
        id: hostId,
        name: hostName,
        rollNo: hostRoll,
        ready: true,
        isHost: true,
      },
    ];
    const timerSeconds = Number(questions[0]?.timer || 30);

    const { rows } = await query(
      `INSERT INTO sessions
         (code, type, title, host_name, status, participant_count, timer_seconds, participants, questions, leaderboard)
       VALUES ($1, $2, $3, $4, 'live', 1, $5, $6::jsonb, $7::jsonb, '[]'::jsonb)
       RETURNING ${SESSION_COLS}`,
      [code, type, title, hostName, timerSeconds, JSON.stringify(participants), JSON.stringify(questions)]
    );

    if (user?.id) {
      const nextStats = {
        ...(user.stats || {}),
        sessionsHosted: (user.stats?.sessionsHosted || 0) + 1,
      };
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    const historyId = `h_${Date.now()}`;
    await query(
      `INSERT INTO session_history
         (id, code, type, role, title, date_label, question_count, participant_count, response_count, avg_accuracy)
       VALUES ($1, $2, $3, 'hosted', $4, 'Today', $5, 1, $6, $7)`,
      [
        historyId,
        code,
        type,
        title,
        questions.length,
        type === "poll" ? 0 : null,
        type === "quiz" ? 0 : null,
      ]
    );

    const formattedCode = `${code.slice(0, 3)} ${code.slice(3, 6)}`;
    await query(
      `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
       VALUES ($1, $2, $3, $4, 'Just now', TRUE, $5, $6)`,
      [
        `n_${Date.now()}`,
        type === "poll" ? "poll" : "live",
        `${title} is Live`,
        `${hostName} created room ${formattedCode}. Tap to open the lobby.`,
        code,
        type,
      ]
    );

    return sendJson(res, 201, mapSessionRow(rows[0]));
  },

  async joinSession(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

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

    const session = mapSessionRow(rows[0]);
    const displayName = String(body.name || "").trim() || user?.name || "Participant";
    const displayRoll = String(body.rollNo || "").trim() || user?.rollNo || "";

    const participants = Array.isArray(session.participants) ? [...session.participants] : [];
    const exists = participants.some((p) => p.name.toLowerCase() === displayName.toLowerCase());
    if (!exists) {
      participants.unshift({
        id: `p_${Date.now()}`,
        name: displayName,
        rollNo: displayRoll,
        ready: true,
        isHost: false,
      });
    }

    const nextCount = Math.max(session.participantCount || 0, participants.length);

    const updated = await query(
      `UPDATE sessions
       SET participants = $1::jsonb, participant_count = $2
       WHERE code = $3
       RETURNING ${SESSION_COLS}`,
      [JSON.stringify(participants), nextCount, cleaned]
    );

    // Maintain 7-day quiz streak & log quiz attendance alert when an authenticated user joins
    if (user?.id) {
      const nextStats = recordQuizStreakActivity(user.stats || {});
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);

      if (nextStats.dailyReminder?.enabled && nextStats.dailyReminder?.quizAlerts !== false) {
        await query(
          `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
           VALUES ($1, 'live', $2, $3, 'Just now', TRUE, $4, $5)`,
          [
            `n_join_${Date.now()}`,
            `Attending — ${session.title}`,
            `Joined room ${cleaned}. Your streak is now ${nextStats.currentStreakDays} ${
              nextStats.currentStreakDays === 1 ? "day" : "days"
            }!`,
            cleaned,
            session.type,
          ]
        );
      }
    }

    return sendJson(res, 200, mapSessionRow(updated.rows[0]));
  },

  async votePoll(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { questionId, optionId } = body;

    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 AND type = 'poll' LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, "Live poll session not found.");
    }

    const session = mapSessionRow(rows[0]);
    let voted = false;
    const nextQuestions = (session.questions || []).map((q) => {
      if (q.id !== questionId) return q;
      return {
        ...q,
        options: (q.options || []).map((opt) => {
          if (opt.id === optionId) {
            voted = true;
            return { ...opt, votes: (opt.votes || 0) + 1 };
          }
          return opt;
        }),
      };
    });

    if (!voted) {
      throw new HttpError(400, "Invalid poll question or option.");
    }

    const { user } = await resolveCurrentUser(req);
    const nextCount = (session.participantCount || 0) + 1;
    const updated = await query(
      `UPDATE sessions
       SET questions = $1::jsonb, participant_count = $2
       WHERE code = $3
       RETURNING ${SESSION_COLS}`,
      [JSON.stringify(nextQuestions), nextCount, cleaned]
    );

    if (user?.id) {
      const nextStats = recordQuizStreakActivity(user.stats || {});
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    return sendJson(res, 200, mapSessionRow(updated.rows[0]));
  },

  async submitQuizResult(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const score = Number(body.score || 0);
    const accuracy = Number(body.accuracy || 0);
    const maxStreak = Number(body.maxStreak || 0);
    const answers = Array.isArray(body.answers) ? body.answers : [];

    const { user } = await resolveCurrentUser(req);
    const playerName = user?.name || String(body.playerName || "").trim() || "Participant";
    const playerId = user?.id || `p_${Date.now()}`;
    const { rows } = await query(
      `SELECT ${SESSION_COLS} FROM sessions WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    const session = rows[0] ? mapSessionRow(rows[0]) : null;

    const baseBoard = (session?.leaderboard || []).filter((r) => r.name !== playerName);
    const board = [
      ...baseBoard,
      {
        id: playerId,
        name: playerName,
        score,
        accuracy,
        avgTime: "6.8s",
        streak: maxStreak,
        isCurrentUser: true,
      },
    ].sort((a, b) => b.score - a.score);

    const rank = board.findIndex((r) => r.isCurrentUser) + 1;
    const targetCode = cleaned || session?.code || "";
    const targetTitle = session?.title || "Quiz Session";

    if (session) {
      const storedBoard = board.map((row) => ({
        id: row.id,
        name: row.name,
        score: row.score,
        accuracy: row.accuracy,
        avgTime: row.avgTime,
        streak: row.streak,
      }));
      await query("UPDATE sessions SET leaderboard = $1::jsonb WHERE code = $2", [
        JSON.stringify(storedBoard),
        session.code,
      ]);
    }

    await query(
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
        targetCode,
        targetTitle,
        score,
        accuracy,
        maxStreak,
        rank,
        board.length,
        JSON.stringify(board),
        JSON.stringify(answers),
      ]
    );

    if (user?.id) {
      const withStreak = recordQuizStreakActivity(user.stats || {});
      const nextStats = {
        ...withStreak,
        sessionsJoined: (user.stats?.sessionsJoined || 0) + 1,
        lastScore: score,
        lastRank: rank,
        avgAccuracy: accuracy,
        bestStreak: Math.max(user.stats?.bestStreak || 0, maxStreak),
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
        `h_${Date.now()}`,
        targetCode,
        targetTitle,
        session?.questions?.length || answers.length || 1,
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
        `n_${Date.now()}`,
        `Completed — ${targetTitle}`,
        `You scored ${score} pts (${accuracy}% accuracy) and ranked #${rank}.`,
        targetCode,
      ]
    );

    return sendJson(res, 200, {
      code: targetCode,
      title: targetTitle,
      score,
      accuracy,
      maxStreak,
      rank,
      totalParticipants: board.length,
      leaderboard: board,
      answers,
    });
  },

  async getLastResult(_req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new HttpError(404, "No quiz results found for this session yet.");
    }

    const { rows } = await query(
      `SELECT code, title, score, accuracy, max_streak, rank, total_participants, leaderboard, answers
       FROM quiz_results
       WHERE code = $1
       LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, "No quiz results found for this session yet.");
    }

    const r = rows[0];
    return sendJson(res, 200, {
      code: r.code,
      title: r.title,
      score: r.score,
      accuracy: r.accuracy,
      maxStreak: r.max_streak,
      rank: r.rank,
      totalParticipants: r.total_participants,
      leaderboard: r.leaderboard || [],
      answers: r.answers || [],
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
