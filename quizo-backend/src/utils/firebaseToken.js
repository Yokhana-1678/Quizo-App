import crypto from "node:crypto";
import { env } from "../config/env.js";

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedCerts = null;
let certsExpiresAt = 0;

function decodeBase64UrlJson(segment) {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return JSON.parse(Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8"));
}

function decodeBase64UrlBuffer(segment) {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

async function fetchFirebasePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiresAt) {
    return cachedCerts;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  let res;
  try {
    res = await fetch(FIREBASE_CERTS_URL, { cache: "no-store", signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }

  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  certsExpiresAt = now + Math.max(60, maxAgeSeconds) * 1000;
  return certs;
}

/**
 * Verifies a Firebase Authentication ID token (RS256) against Google's official public X.509 keys.
 * Returns normalized verified claims: { uid, email, name, picture, emailVerified, provider }.
 */
export async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Missing Firebase ID token.");
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    throw new Error("Unable to decode Firebase ID token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Firebase token signing algorithm.");
  }

  let certs = await fetchFirebasePublicCerts(false);
  let pemCert = certs[header.kid];
  if (!pemCert) {
    certs = await fetchFirebasePublicCerts(true);
    pemCert = certs[header.kid];
  }
  if (!pemCert) {
    throw new Error("Firebase token key ID is not recognized.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64UrlBuffer(signatureB64);
  const isValidSignature = verifier.verify(pemCert, signature);
  if (!isValidSignature) {
    throw new Error("Invalid Firebase ID token signature.");
  }

  const projectId = env.FIREBASE_PROJECT_ID;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new Error("Firebase token audience mismatch.");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("Firebase token issuer mismatch.");
  }
  if (typeof payload.sub !== "string" || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error("Firebase token subject (UID) is invalid.");
  }
  const expNum = Number(payload.exp);
  if (!Number.isFinite(expNum) || expNum <= nowSec - 60) {
    throw new Error("Firebase ID token has expired.");
  }
  const iatNum = Number(payload.iat);
  if (payload.iat !== undefined && (!Number.isFinite(iatNum) || iatNum > nowSec + 60)) {
    throw new Error("Firebase ID token issued-at timestamp is invalid.");
  }

  return {
    uid: payload.sub.trim(),
    email: String(payload.email || "").trim().toLowerCase(),
    name: String(payload.name || "").trim(),
    picture: String(payload.picture || "").trim(),
    emailVerified: Boolean(payload.email_verified),
    provider: payload.firebase?.sign_in_provider || "google.com",
  };
}
