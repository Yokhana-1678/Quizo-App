import { query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { generateSessionCode } from "../utils/crypto.js";
import { HttpError, readJsonBody, sendJson } from "../utils/http.js";
import { recordQuizStreakActivity } from "../utils/streak.js";

const BATTLE_COLS =
  "code, title, host_id, host_name, status, timer_seconds, questions, players, winner_name, started_at, created_at";

function rankPlayers(players = []) {
  return [...players].sort((a, b) => {
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    if ((b.correctCount || 0) !== (a.correctCount || 0)) {
      return (b.correctCount || 0) - (a.correctCount || 0);
    }
    return (a.joinedAt || 0) - (b.joinedAt || 0);
  });
}

function mapBattleRow(row) {
  if (!row) return null;
  const rankedPlayers = rankPlayers(row.players || []).map((p, idx) => ({
    ...p,
    rank: idx + 1,
  }));
  return {
    code: row.code,
    title: row.title,
    hostId: row.host_id,
    hostName: row.host_name,
    status: row.status,
    timerSeconds: row.timer_seconds,
    questions: row.questions || [],
    players: rankedPlayers,
    winnerName: row.winner_name || (row.status === "finished" ? rankedPlayers[0]?.name || "" : ""),
    startedAt: row.started_at,
    createdAt: row.created_at,
  };
}

export const battleController = {
  async list(_req, res) {
    const { rows } = await query(
      `SELECT ${BATTLE_COLS} FROM quiz_battles ORDER BY created_at DESC LIMIT 20`
    );
    return sendJson(res, 200, rows.map(mapBattleRow));
  },

  async getByCode(_req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const { rows } = await query(
      `SELECT ${BATTLE_COLS} FROM quiz_battles WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, `No Quiz Battle found for code ${cleaned || "—"}.`);
    }
    return sendJson(res, 200, mapBattleRow(rows[0]));
  },

  async create(req, res) {
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    const title = String(body.title || "").trim();
    const hostName = String(body.hostName || "").trim() || user?.name || "Host";
    const hostId = user?.id || `player_${Date.now()}`;
    const timerSeconds = Math.max(10, Math.min(90, Number(body.timerSeconds || 25)));

    let questions = Array.isArray(body.questions) ? body.questions : [];
    // Allow starting a battle directly from an existing quiz session code
    if (questions.length === 0 && body.sourceSessionCode) {
      const cleanedSrc = String(body.sourceSessionCode).replace(/\D/g, "");
      const src = await query("SELECT title, questions FROM sessions WHERE code = $1 LIMIT 1", [
        cleanedSrc,
      ]);
      if (src.rows[0]?.questions?.length) {
        questions = src.rows[0].questions;
      }
    }

    if (!title) {
      throw new HttpError(400, "Battle title is required.");
    }
    if (questions.length === 0) {
      throw new HttpError(400, "Add at least one question or select a quiz to create a battle.");
    }

    const { rows: existing } = await query("SELECT code FROM quiz_battles");
    const code = generateSessionCode(new Set(existing.map((r) => r.code)));

    const initialPlayers = [
      {
        id: hostId,
        name: hostName,
        isHost: true,
        score: 0,
        correctCount: 0,
        answeredCount: 0,
        streak: 0,
        finished: false,
        answeredIds: [],
        joinedAt: Date.now(),
      },
    ];

    const { rows } = await query(
      `INSERT INTO quiz_battles
         (code, title, host_id, host_name, status, timer_seconds, questions, players)
       VALUES ($1, $2, $3, $4, 'waiting', $5, $6::jsonb, $7::jsonb)
       RETURNING ${BATTLE_COLS}`,
      [code, title, hostId, hostName, timerSeconds, JSON.stringify(questions), JSON.stringify(initialPlayers)]
    );

    await query(
      `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
       VALUES ($1, 'live', $2, $3, 'Just now', TRUE, $4, 'battle')`,
      [
        `n_btl_${Date.now()}`,
        `Quiz Battle Open — ${title}`,
        `${hostName} opened Battle Room ${code.slice(0, 3)} ${code.slice(3, 6)}. Challenge friends now!`,
        code,
      ]
    );

    return sendJson(res, 201, {
      battle: mapBattleRow(rows[0]),
      playerId: hostId,
    });
  },

  async join(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

    const { rows } = await query(
      `SELECT ${BATTLE_COLS} FROM quiz_battles WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, `No Quiz Battle found for code ${cleaned || "—"}.`);
    }

    const battle = rows[0];
    if (battle.status === "finished") {
      throw new HttpError(400, "This Quiz Battle has already finished.");
    }

    const playerName = String(body.name || "").trim() || user?.name || "Challenger";
    const players = Array.isArray(battle.players) ? [...battle.players] : [];
    const existing = players.find(
      (p) =>
        (user?.id && p.id === user.id) ||
        p.name.toLowerCase() === playerName.toLowerCase()
    );

    let playerId;
    if (existing) {
      playerId = existing.id;
    } else {
      playerId = user?.id || `player_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      players.push({
        id: playerId,
        name: playerName,
        isHost: false,
        score: 0,
        correctCount: 0,
        answeredCount: 0,
        streak: 0,
        finished: false,
        answeredIds: [],
        joinedAt: Date.now(),
      });
    }

    const updated = await query(
      `UPDATE quiz_battles SET players = $1::jsonb WHERE code = $2 RETURNING ${BATTLE_COLS}`,
      [JSON.stringify(players), cleaned]
    );

    return sendJson(res, 200, {
      battle: mapBattleRow(updated.rows[0]),
      playerId,
    });
  },

  async start(_req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const { rows } = await query(
      `UPDATE quiz_battles
       SET status = 'live', started_at = COALESCE(started_at, NOW())
       WHERE code = $1
       RETURNING ${BATTLE_COLS}`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, "Quiz Battle room not found.");
    }
    return sendJson(res, 200, mapBattleRow(rows[0]));
  },

  async submitAnswer(req, res, params) {
    const cleaned = String(params.code || "").replace(/\D/g, "");
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);

    const { rows } = await query(
      `SELECT ${BATTLE_COLS} FROM quiz_battles WHERE code = $1 LIMIT 1`,
      [cleaned]
    );
    if (!rows[0]) {
      throw new HttpError(404, "Quiz Battle room not found.");
    }

    const battle = rows[0];
    const questions = Array.isArray(battle.questions) ? battle.questions : [];
    const qIndex = Number(body.questionIndex ?? 0);
    const question = questions[qIndex];
    if (!question) {
      throw new HttpError(400, "Invalid question index.");
    }

    const playerId = String(body.playerId || user?.id || "").trim();
    const playerName = String(body.playerName || user?.name || "Player").trim();
    const selectedIndex = body.selectedIndex === null || body.selectedIndex === undefined
      ? null
      : Number(body.selectedIndex);
    const remainingSeconds = Math.max(0, Number(body.remainingSeconds || 0));

    const isCorrect = selectedIndex !== null && selectedIndex === Number(question.correctIndex);
    const qKey = String(question.id || `q_${qIndex}`);

    const players = Array.isArray(battle.players) ? [...battle.players] : [];
    let playerIdx = players.findIndex(
      (p) => (playerId && p.id === playerId) || p.name.toLowerCase() === playerName.toLowerCase()
    );

    if (playerIdx === -1) {
      players.push({
        id: playerId || `player_${Date.now()}`,
        name: playerName,
        isHost: false,
        score: 0,
        correctCount: 0,
        answeredCount: 0,
        streak: 0,
        finished: false,
        answeredIds: [],
        joinedAt: Date.now(),
      });
      playerIdx = players.length - 1;
    }

    const target = { ...players[playerIdx] };
    const answeredIds = Array.isArray(target.answeredIds) ? [...target.answeredIds] : [];
    let earned = 0;

    if (!answeredIds.includes(qKey)) {
      answeredIds.push(qKey);
      const nextStreak = isCorrect ? (target.streak || 0) + 1 : 0;
      earned = isCorrect ? 100 + Math.round(remainingSeconds * 5) + (nextStreak >= 2 ? 25 : 0) : 0;
      target.score = (target.score || 0) + earned;
      target.correctCount = (target.correctCount || 0) + (isCorrect ? 1 : 0);
      target.streak = nextStreak;
      target.answeredCount = answeredIds.length;
      target.answeredIds = answeredIds;
      target.finished = answeredIds.length >= questions.length;
      players[playerIdx] = target;
    }

    const allFinished = players.length > 0 && players.every((p) => p.finished);
    const ranked = rankPlayers(players);
    const nextStatus = allFinished ? "finished" : battle.status === "waiting" ? "live" : battle.status;
    const winnerName = allFinished ? ranked[0]?.name || "" : battle.winner_name || "";

    const updated = await query(
      `UPDATE quiz_battles
       SET players = $1::jsonb, status = $2, winner_name = $3, started_at = COALESCE(started_at, NOW())
       WHERE code = $4
       RETURNING ${BATTLE_COLS}`,
      [JSON.stringify(players), nextStatus, winnerName, cleaned]
    );

    // Update streak & award Battle Champion badge if finished #1
    if (user?.id && target.finished) {
      let nextStats = recordQuizStreakActivity(user.stats || {});
      const badges = new Set(Array.isArray(nextStats.badges) ? nextStats.badges : []);
      if (ranked[0]?.id === user.id) {
        badges.add("battle_victor");
      }
      nextStats = {
        ...nextStats,
        badges: Array.from(badges),
        lastScore: target.score,
      };
      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(nextStats),
        user.id,
      ]);
    }

    return sendJson(res, 200, {
      isCorrect,
      earned,
      correctIndex: Number(question.correctIndex),
      battle: mapBattleRow(updated.rows[0]),
    });
  },
};
