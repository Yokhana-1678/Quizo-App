import crypto from "node:crypto";
import { env } from "../config/env.js";

/** Hash a password using salted scrypt */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/** Verify a password against a stored salt:hash string */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(String(password), salt, 64);
  const stored = Buffer.from(keyHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

/** Sign a compact HS256 JWT token valid for 7 days */
export function signToken(payload, ttlSeconds = 7 * 24 * 60 * 60) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${body}.${sig}`;
}

/** Verify an HS256 JWT token and return its payload or null */
export function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(body));
    const exp = Number(decoded?.exp);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/** Generate a cryptographically random 4-digit OTP (1000-9999) */
export function generateFourDigitOtp() {
  return String(crypto.randomInt(1000, 10000));
}

/** Hash an OTP or one-time reset token with HMAC-SHA256 keyed by server JWT_SECRET */
export function hashOtpSecret(scope, value) {
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`${String(scope || "").trim().toLowerCase()}:${String(value || "").trim()}`)
    .digest("hex");
}

/** Timing-safe comparison for HMAC-SHA256 hex digests */
export function verifyOtpSecret(scope, value, storedDigest) {
  if (!storedDigest || typeof storedDigest !== "string") return false;
  const computed = hashOtpSecret(scope, value);
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(storedDigest, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Constant-time string comparison for secrets */
export function safeCompareStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Generate a cryptographically random one-time password reset token */
export function generateResetToken() {
  return crypto.randomBytes(24).toString("hex");
}

/** Generate a unique 6-digit session join code (100000-999999) */
export function generateSessionCode(existingCodes = new Set()) {
  for (let i = 0; i < 30; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!existingCodes.has(code)) return code;
  }
  return String(crypto.randomInt(100000, 1000000));
}
