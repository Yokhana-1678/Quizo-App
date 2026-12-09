import crypto from "node:crypto";
import { query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { HttpError, readJsonBody, sendJson, toSafeInt } from "../utils/http.js";

const SAVED_COLS =
  "id, user_id, source_type, session_code, session_title, question_id, prompt, image_url, options, correct_index, explanation, why_wrong, created_at";

function mapSavedRow(row) {
  return {
    id: row.id,
    sourceType: row.source_type,
    sessionCode: row.session_code,
    sessionTitle: row.session_title,
    questionId: row.question_id,
    prompt: row.prompt,
    imageUrl: row.image_url || "",
    options: row.options || [],
    correctIndex: row.correct_index,
    explanation: row.explanation || "",
    whyWrong: row.why_wrong || "",
    createdAt: row.created_at,
  };
}

export const bookmarkController = {
  async list(req, res) {
    const { user } = await resolveCurrentUser(req);
    const ownerId = user?.id || "guest";
    const { rows } = await query(
      `SELECT ${SAVED_COLS} FROM saved_questions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [ownerId]
    );
    return sendJson(res, 200, rows.map(mapSavedRow));
  },

  async save(req, res) {
    const body = await readJsonBody(req);
    const { user } = await resolveCurrentUser(req);
    const ownerId = user?.id || "guest";

    const prompt = String(body.prompt || "").trim();
    if (!prompt) {
      throw new HttpError(400, "Question prompt is required to bookmark.");
    }

    // Prevent exact duplicates for the same user
    const existing = await query(
      `SELECT ${SAVED_COLS} FROM saved_questions WHERE user_id = $1 AND prompt = $2 LIMIT 1`,
      [ownerId, prompt]
    );
    if (existing.rows[0]) {
      return sendJson(res, 200, mapSavedRow(existing.rows[0]));
    }

    const id = `bm_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const options = Array.isArray(body.options) ? body.options : [];
    const correctIndex = toSafeInt(body.correctIndex, 0, 0, Math.max(0, options.length - 1));

    const { rows } = await query(
      `INSERT INTO saved_questions
         (id, user_id, source_type, session_code, session_title, question_id, prompt, image_url, options, correct_index, explanation, why_wrong)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)
       RETURNING ${SAVED_COLS}`,
      [
        id,
        ownerId,
        String(body.sourceType || "quiz"),
        String(body.sessionCode || ""),
        String(body.sessionTitle || "Saved Quiz"),
        String(body.questionId || ""),
        prompt,
        String(body.imageUrl || ""),
        JSON.stringify(options),
        correctIndex,
        String(body.explanation || ""),
        String(body.whyWrong || ""),
      ]
    );

    return sendJson(res, 201, mapSavedRow(rows[0]));
  },

  async remove(req, res, params) {
    const { user } = await resolveCurrentUser(req);
    const ownerId = user?.id || "guest";
    const id = String(params.id || "").trim();
    if (!id) {
      throw new HttpError(400, "Bookmark ID is required.");
    }

    await query("DELETE FROM saved_questions WHERE id = $1 AND user_id = $2", [id, ownerId]);
    return sendJson(res, 200, { ok: true, id });
  },
};
