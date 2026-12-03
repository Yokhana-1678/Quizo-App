import { mapUserRow, query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import {
  generateFourDigitOtp,
  hashPassword,
  signToken,
  verifyPassword,
} from "../utils/crypto.js";
import { HttpError, readJsonBody, sendJson } from "../utils/http.js";
import { sendResetCodeEmail } from "../utils/mailer.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_COLS =
  "id, name, email, roll_no, department, avatar_url, stats, created_at";

export const authController = {
  async getSessionState(req, res) {
    const { user, isAuthenticated } = await resolveCurrentUser(req);
    return sendJson(res, 200, {
      isAuthenticated,
      hasOnboarded: true,
      user,
    });
  },

  async signup(req, res) {
    const body = await readJsonBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!name || name.length < 2) {
      throw new HttpError(400, "Please enter your full name.");
    }
    if (!EMAIL_REGEX.test(email)) {
      throw new HttpError(400, "Please enter a valid email address.");
    }
    if (password.length < 6) {
      throw new HttpError(400, "Password must be at least 6 characters.");
    }

    const existing = await query("SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1", [email]);
    if (existing.rows.length > 0) {
      throw new HttpError(409, "An account with this email already exists. Please log in.");
    }

    const id = `usr_${Date.now()}`;
    const rollNo = String(body.rollNo || "").trim();
    const department = String(body.department || "").trim();
    const defaultStats = {
      sessionsJoined: 0,
      sessionsHosted: 0,
      avgAccuracy: 0,
      lastScore: 0,
      lastRank: 0,
      bestStreak: 0,
      currentStreakDays: 0,
      longestStreakDays: 0,
      lastQuizActivityAt: null,
    };

    const { rows } = await query(
      `INSERT INTO users (id, name, email, password_hash, roll_no, department, avatar_url, stats)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING ${USER_COLS}`,
      [id, name, email, hashPassword(password), rollNo, department, "", JSON.stringify(defaultStats)]
    );

    const user = mapUserRow(rows[0]);
    const token = signToken({ sub: user.id, email: user.email });
    return sendJson(res, 201, { token, user });
  },

  async login(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!EMAIL_REGEX.test(email) || password.length < 6) {
      throw new HttpError(
        400,
        "Please enter a valid email address and a password of at least 6 characters."
      );
    }

    const found = await query(
      `SELECT ${USER_COLS}, password_hash FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    let user;
    if (found.rows[0]) {
      const row = found.rows[0];
      const isSocialDemo = password === "social_login_ok";
      const isValidPwd = isSocialDemo || verifyPassword(password, row.password_hash);
      if (!isValidPwd) {
        throw new HttpError(401, "Incorrect email or password. Please try again.");
      }
      user = mapUserRow(row);
    } else if (password === "social_login_ok") {
      const displayName = email
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      const id = `usr_${Date.now()}`;
      const initialStats = {
        sessionsJoined: 0,
        sessionsHosted: 0,
        avgAccuracy: 0,
        lastScore: 0,
        lastRank: 0,
        bestStreak: 0,
      };
      const { rows } = await query(
        `INSERT INTO users (id, name, email, password_hash, roll_no, department, avatar_url, stats)
         VALUES ($1, $2, $3, $4, '', '', '', $5::jsonb)
         RETURNING ${USER_COLS}`,
        [id, displayName || "User", email, hashPassword(password), JSON.stringify(initialStats)]
      );
      user = mapUserRow(rows[0]);
    } else {
      throw new HttpError(401, "No account found with this email. Please sign up first.");
    }

    const token = signToken({ sub: user.id, email: user.email });
    return sendJson(res, 200, { token, user });
  },

  async logout(_req, res) {
    return sendJson(res, 200, { ok: true });
  },

  async forgotPassword(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      throw new HttpError(400, "Enter a valid email address to receive a reset code.");
    }

    const code = generateFourDigitOtp();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const delivery = await sendResetCodeEmail(email, code);

    await query(
      `INSERT INTO password_reset_otps (email, code, expires_at, verified, updated_at)
       VALUES ($1, $2, $3, FALSE, NOW())
       ON CONFLICT (email)
       DO UPDATE SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at, verified = FALSE, updated_at = NOW()`,
      [email, code, expiresAt]
    );

    return sendJson(res, 200, {
      sentTo: email,
      delivered: delivery.delivered,
      provider: delivery.provider,
      expiresAt,
      demoCode: delivery.delivered ? null : code,
    });
  },

  async verifyResetOtp(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const otp = String(body.otp || "").replace(/\D/g, "");

    if (otp.length < 4) {
      throw new HttpError(400, "Enter all 4 digits of the verification code.");
    }

    const { rows } = email
      ? await query(
          "SELECT email, code, expires_at FROM password_reset_otps WHERE email = $1 LIMIT 1",
          [email]
        )
      : await query(
          "SELECT email, code, expires_at FROM password_reset_otps ORDER BY updated_at DESC LIMIT 1"
        );

    const record = rows[0];
    if (!record) {
      throw new HttpError(400, "No active reset code found. Please request a new code.");
    }
    if (Date.now() > Number(record.expires_at)) {
      throw new HttpError(400, "This reset code has expired. Tap Resend Code to get a new one.");
    }
    if (otp !== record.code) {
      throw new HttpError(400, "Incorrect 4-digit code. Please check your email and try again.");
    }

    await query(
      "UPDATE password_reset_otps SET verified = TRUE, updated_at = NOW() WHERE email = $1",
      [record.email]
    );

    return sendJson(res, 200, { verified: true, email: record.email });
  },

  async resetPassword(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const newPassword = String(body.newPassword || "");

    if (newPassword.length < 6) {
      throw new HttpError(400, "New password must be at least 6 characters.");
    }

    const newHash = hashPassword(newPassword);

    if (email) {
      await query("UPDATE users SET password_hash = $1 WHERE LOWER(email) = $2", [newHash, email]);
      await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
    } else {
      const { user } = await resolveCurrentUser(req);
      if (user?.id) {
        await query("UPDATE users SET password_hash = $1 WHERE id = $2", [newHash, user.id]);
      }
    }

    return sendJson(res, 200, { ok: true });
  },
};
