import crypto from "node:crypto";
import { mapUserRow, query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import {
  generateFourDigitOtp,
  generateResetToken,
  hashOtpSecret,
  hashPassword,
  signToken,
  verifyOtpSecret,
  verifyPassword,
} from "../utils/crypto.js";
import { verifyFirebaseIdToken } from "../utils/firebaseToken.js";
import { HttpError, readJsonBody, sendJson } from "../utils/http.js";
import { sendResetCodeEmail } from "../utils/mailer.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_COLS =
  "id, name, email, roll_no, department, avatar_url, stats, created_at";
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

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

    const id = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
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

    let rows;
    try {
      const inserted = await query(
        `INSERT INTO users (id, name, email, password_hash, roll_no, department, avatar_url, stats)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING ${USER_COLS}`,
        [id, name, email, hashPassword(password), rollNo, department, "", JSON.stringify(defaultStats)]
      );
      rows = inserted.rows;
    } catch (err) {
      if (err?.code === "23505") {
        throw new HttpError(409, "An account with this email already exists. Please log in.");
      }
      throw err;
    }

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

    if (!found.rows[0]) {
      throw new HttpError(401, "No account found with this email. Please sign up first.");
    }

    const row = found.rows[0];
    if (!verifyPassword(password, row.password_hash)) {
      throw new HttpError(401, "Incorrect email or password. Please try again.");
    }

    const user = mapUserRow(row);
    const token = signToken({ sub: user.id, email: user.email });
    return sendJson(res, 200, { token, user });
  },

  async firebaseAuth(req, res) {
    const body = await readJsonBody(req);
    const idToken = String(body.idToken || "").trim();
    if (!idToken) {
      throw new HttpError(400, "Firebase ID token is required.");
    }

    let claims;
    try {
      claims = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      throw new HttpError(401, err?.message || "Invalid or expired Firebase authentication token.");
    }

    const email = claims.email;
    if (!EMAIL_REGEX.test(email)) {
      throw new HttpError(400, "Your Firebase account did not provide a valid email address.");
    }

    const firebaseUserId = `fb_${claims.uid}`;
    const displayName =
      claims.name ||
      String(body.name || "").trim() ||
      email
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    const avatarUrl = claims.picture || String(body.photoURL || "").trim();

    // Match by Firebase UID first; only auto-link by email if Firebase verified ownership
    let existing = await query(
      `SELECT ${USER_COLS} FROM users WHERE id = $1 LIMIT 1`,
      [firebaseUserId]
    );
    if (!existing.rows[0]) {
      const emailLookup = await query(
        `SELECT ${USER_COLS} FROM users WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      if (emailLookup.rows[0]) {
        if (!claims.emailVerified) {
          throw new HttpError(
            403,
            "Please verify your email address before linking it to an existing Quizo account."
          );
        }
        existing = emailLookup;
      }
    }

    let user;
    let isNewUser = false;

    if (existing.rows[0]) {
      const current = existing.rows[0];
      const nextName = current.name || displayName;
      const nextAvatar = avatarUrl || current.avatar_url || "";
      const { rows } = await query(
        `UPDATE users
         SET name = $1, avatar_url = $2
         WHERE id = $3
         RETURNING ${USER_COLS}`,
        [nextName, nextAvatar, current.id]
      );
      user = mapUserRow(rows[0] || current);
    } else {
      isNewUser = true;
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
      const randomSecret = crypto.randomBytes(32).toString("hex");
      try {
        const { rows } = await query(
          `INSERT INTO users (id, name, email, password_hash, roll_no, department, avatar_url, stats)
           VALUES ($1, $2, $3, $4, '', 'Learner', $5, $6::jsonb)
           ON CONFLICT (id) DO UPDATE
           SET name = COALESCE(NULLIF(users.name, ''), EXCLUDED.name),
               avatar_url = COALESCE(NULLIF(EXCLUDED.avatar_url, ''), users.avatar_url)
           RETURNING ${USER_COLS}`,
          [
            firebaseUserId,
            displayName || "Quizo Learner",
            email,
            hashPassword(randomSecret),
            avatarUrl,
            JSON.stringify(defaultStats),
          ]
        );
        user = mapUserRow(rows[0]);
      } catch (err) {
        if (err?.code === "23505" && claims.emailVerified) {
          const raced = await query(
            `SELECT ${USER_COLS} FROM users WHERE id = $1 OR LOWER(email) = $2 LIMIT 1`,
            [firebaseUserId, email]
          );
          if (raced.rows[0]) {
            isNewUser = false;
            user = mapUserRow(raced.rows[0]);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }

    const token = signToken({ sub: user.id, email: user.email, firebaseUid: claims.uid });
    return sendJson(res, isNewUser ? 201 : 200, {
      token,
      user: {
        ...user,
        uid: claims.uid,
        photoURL: user.avatarUrl || avatarUrl,
      },
      isNewUser,
    });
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

    const userLookup = await query(
      "SELECT id, name, email FROM users WHERE LOWER(email) = $1 LIMIT 1",
      [email]
    );
    const registeredUser = userLookup.rows[0];
    if (!registeredUser) {
      throw new HttpError(404, "No Quizo account is registered with this email address.");
    }

    // Enforce 30-second cooldown between OTP email dispatches per address
    const recentOtp = await query(
      "SELECT updated_at FROM password_reset_otps WHERE email = $1 LIMIT 1",
      [email]
    );
    if (recentOtp.rows[0]?.updated_at) {
      const elapsedMs = Date.now() - new Date(recentOtp.rows[0].updated_at).getTime();
      if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        throw new HttpError(
          429,
          `Please wait ${waitSec}s before requesting another reset code.`
        );
      }
    }

    const code = generateFourDigitOtp();
    const codeHash = hashOtpSecret(`otp:${email}`, code);
    const expiresAt = Date.now() + OTP_TTL_MS;
    const delivery = await sendResetCodeEmail(email, code, registeredUser.name);

    if (!delivery.delivered) {
      throw new HttpError(
        503,
        delivery.reason || "Unable to send reset code email right now. Please try again later."
      );
    }

    await query(
      `INSERT INTO password_reset_otps (email, code, expires_at, verified, attempts, reset_token, updated_at)
       VALUES ($1, $2, $3, FALSE, 0, NULL, NOW())
       ON CONFLICT (email)
       DO UPDATE SET
         code = EXCLUDED.code,
         expires_at = EXCLUDED.expires_at,
         verified = FALSE,
         attempts = 0,
         reset_token = NULL,
         updated_at = NOW()`,
      [email, codeHash, expiresAt]
    );

    return sendJson(res, 200, {
      sentTo: email,
      delivered: true,
      provider: delivery.provider,
      expiresAt,
    });
  },

  async verifyResetOtp(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const otp = String(body.otp || "").replace(/\D/g, "");

    if (!EMAIL_REGEX.test(email)) {
      throw new HttpError(400, "A valid email address is required to verify the reset code.");
    }
    if (otp.length !== 4) {
      throw new HttpError(400, "Enter all 4 digits of the verification code.");
    }

    const { rows } = await query(
      "SELECT email, code, expires_at, verified, attempts FROM password_reset_otps WHERE email = $1 LIMIT 1",
      [email]
    );

    const record = rows[0];
    if (!record || record.verified || !record.code) {
      throw new HttpError(400, "No active reset code found. Please request a new code.");
    }
    if (Date.now() > Number(record.expires_at)) {
      await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
      throw new HttpError(400, "This reset code has expired. Tap Resend Code to get a new one.");
    }

    const currentAttempts = Number(record.attempts || 0);
    if (currentAttempts >= OTP_MAX_ATTEMPTS) {
      await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
      throw new HttpError(
        429,
        "Too many incorrect attempts. Please request a new 4-digit reset code."
      );
    }

    const isValidCode = verifyOtpSecret(`otp:${email}`, otp, record.code);
    if (!isValidCode) {
      const { rows: updatedRows } = await query(
        `UPDATE password_reset_otps
         SET attempts = attempts + 1
         WHERE email = $1 AND verified = FALSE
         RETURNING attempts`,
        [email]
      );
      const nextAttempts = Number(updatedRows[0]?.attempts || currentAttempts + 1);
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
        throw new HttpError(
          429,
          "Too many incorrect attempts. Please request a new 4-digit reset code."
        );
      }
      const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
      throw new HttpError(
        400,
        `Incorrect 4-digit code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`
      );
    }

    const resetToken = generateResetToken();
    const resetTokenHash = hashOtpSecret(`reset:${email}`, resetToken);
    const resetExpiresAt = Date.now() + 10 * 60 * 1000;

    const { rows: verifiedRows } = await query(
      `UPDATE password_reset_otps
       SET verified = TRUE, code = '', reset_token = $1, expires_at = $2, updated_at = NOW()
       WHERE email = $3 AND verified = FALSE
       RETURNING email`,
      [resetTokenHash, resetExpiresAt, email]
    );
    if (!verifiedRows[0]) {
      throw new HttpError(400, "This reset code has already been used. Please request a new code.");
    }

    return sendJson(res, 200, { verified: true, email, resetToken });
  },

  async resetPassword(req, res) {
    const body = await readJsonBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const newPassword = String(body.newPassword || "");
    const resetToken = String(body.resetToken || "").trim();

    if (newPassword.length < 6) {
      throw new HttpError(400, "New password must be at least 6 characters.");
    }

    const newHash = hashPassword(newPassword);

    if (email) {
      const otpCheck = await query(
        "SELECT verified, expires_at, reset_token FROM password_reset_otps WHERE email = $1 LIMIT 1",
        [email]
      );
      const record = otpCheck.rows[0];
      if (!record || !record.verified) {
        throw new HttpError(403, "Please verify your 4-digit reset code before changing your password.");
      }
      if (Date.now() > Number(record.expires_at)) {
        await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
        throw new HttpError(400, "Your reset session expired. Please request a new 4-digit code.");
      }
      if (!resetToken || !verifyOtpSecret(`reset:${email}`, resetToken, record.reset_token)) {
        throw new HttpError(403, "Invalid or expired reset session. Please verify a fresh 4-digit code.");
      }

      await query("UPDATE users SET password_hash = $1 WHERE LOWER(email) = $2", [newHash, email]);
      await query("DELETE FROM password_reset_otps WHERE email = $1", [email]);
    } else {
      const { user } = await resolveCurrentUser(req);
      if (!user?.id) {
        throw new HttpError(401, "You must be signed in to change your password.");
      }
      const currentPassword = String(body.currentPassword || "");
      if (!currentPassword) {
        throw new HttpError(400, "Please enter your current password.");
      }
      const { rows: pwRows } = await query(
        "SELECT password_hash FROM users WHERE id = $1 LIMIT 1",
        [user.id]
      );
      if (!pwRows[0] || !verifyPassword(currentPassword, pwRows[0].password_hash)) {
        throw new HttpError(401, "Current password is incorrect.");
      }
      await query("UPDATE users SET password_hash = $1 WHERE id = $2", [newHash, user.id]);
    }

    return sendJson(res, 200, { ok: true });
  },
};
