/**
 * Quizo API Layer — Connected to Quizo Backend (http://localhost:5000/api) + Neon Postgres
 * Uses real REST API endpoints backed by Neon Lakebase Postgres with automatic JWT auth headers.
 * Contains zero default/seed mock data — all records come strictly from user input.
 */

import { signOutFirebase } from "./firebaseAuth";
import { clearAllQuizAttempts } from "./quizAttempt";

const DIRECT_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://br-purple-snow-bigxx7g7-quizoapi.compute.c-5.ap-southeast-1.aws.neon.tech/api"
).replace(/\/+$/, "");

const PUBLIC_PROXY_API_BASE = "https://quizo-app-live.netlify.app/api";

function getApiBaseCandidates() {
  if (typeof window !== "undefined") {
    const origin = window.location.origin || "";
    const isNetlifyPublic =
      /^https:\/\/.+netlify\.app$/i.test(origin) ||
      (!origin.startsWith("capacitor://") &&
        !origin.startsWith("ionic://") &&
        !origin.startsWith("file://") &&
        !/^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|0\.0\.0\.0)(:\d+)?$/i.test(origin));

    if (isNetlifyPublic) {
      // Same-origin Netlify proxy first (zero CORS preflight!), direct Neon Functions fallback
      return [`${origin.replace(/\/+$/, "")}/api`, DIRECT_API_BASE];
    }
  }
  // In Capacitor APK / local dev: direct Neon Functions first, Netlify edge proxy fallback
  return DIRECT_API_BASE === PUBLIC_PROXY_API_BASE
    ? [DIRECT_API_BASE]
    : [DIRECT_API_BASE, PUBLIC_PROXY_API_BASE];
}

const KEYS = {
  TOKEN: "quizo_token_v1",
  USER: "quizo_user_v1",
  AUTH: "quizo_auth_v1",
  ONBOARDED: "quizo_onboarded_v1",
  SESSIONS: "quizo_sessions_v1",
  NOTIFICATIONS: "quizo_notifications_v1",
  HISTORY: "quizo_history_v1",
  LAST_RESULT: "quizo_last_result_v1",
  HOSTED_SESSIONS: "quizo_hosted_sessions_v1",
  JOINED_PARTICIPANTS: "quizo_joined_participants_v1",
};

const EMPTY_USER = {
  id: "",
  name: "",
  email: "",
  rollNo: "",
  department: "",
  avatarUrl: "",
  stats: {
    sessionsJoined: 0,
    sessionsHosted: 0,
    avgAccuracy: 0,
    lastScore: 0,
    lastRank: 0,
    bestStreak: 0,
    currentStreakDays: 0,
    longestStreakDays: 0,
    lastQuizActivityAt: null,
    daysUntilExpiry: 0,
    streakStatus: "inactive",
  },
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readStorage(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  if (typeof window === "undefined") return;
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

const AUTH_CHANGED_EVENT = "quizo-auth-changed";
const inFlightFirebaseSyncs = new Map();

function notifyAuthChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

function clearUserSessionCaches() {
  writeStorage(KEYS.HOSTED_SESSIONS, null);
  writeStorage(KEYS.JOINED_PARTICIPANTS, null);
  writeStorage(KEYS.LAST_RESULT, null);
  writeStorage(KEYS.HISTORY, null);
  writeStorage(KEYS.NOTIFICATIONS, null);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem("quizo_daily_reminder_v1");
    } catch {
      // Ignore storage errors
    }
  }
  clearAllQuizAttempts();
}

function clearCachesIfAccountChanged(nextUser) {
  const prevUser = readStorage(KEYS.USER, null);
  const prevKey = prevUser?.id || prevUser?.email || "";
  const nextKey = nextUser?.id || nextUser?.email || "";
  if (prevKey && nextKey && prevKey !== nextKey) {
    clearUserSessionCaches();
  }
}

class BackendApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Execute a JSON request against Quizo Backend with dual-path failover & cold-start retry */
async function requestBackend(path, { method = "GET", body } = {}) {
  const token = readStorage(KEYS.TOKEN, "");
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const bases = getApiBaseCandidates();
  let lastNetworkError = null;

  for (let bIdx = 0; bIdx < bases.length; bIdx++) {
    const base = bases[bIdx];
    const maxAttempts = bIdx === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(`${base}${path}`, {
          method,
          headers,
          cache: "no-store",
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // If proxy returns 502/503/504 during cold start, retry or try next base
          if (res.status >= 502 && res.status <= 504 && (attempt + 1 < maxAttempts || bIdx + 1 < bases.length)) {
            lastNetworkError = new Error(`Gateway ${res.status}`);
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          throw new BackendApiError(res.status, data.error || `Request failed (${res.status})`);
        }
        return data;
      } catch (err) {
        if (err instanceof BackendApiError) {
          throw err;
        }
        lastNetworkError = err;
        if (attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 600));
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  throw lastNetworkError || new Error("Network error contacting Quizo server.");
}

/**
 * Call backend first; surface real backend validation/auth errors directly,
 * and fall back to offlineFn only when the backend server cannot be reached.
 */
async function withBackendFallback(backendFn, offlineFn) {
  try {
    return await backendFn();
  } catch (err) {
    if (err instanceof BackendApiError) {
      throw new Error(err.message);
    }
    return offlineFn();
  }
}

export const healthApi = {
  async check() {
    return requestBackend("/health");
  },
};

export const authApi = {
  async getSessionState() {
    return withBackendFallback(
      async () => {
        const data = await requestBackend("/auth/session");
        if (data.isAuthenticated && data.user) {
          writeStorage(KEYS.USER, data.user);
        } else if (!data.isAuthenticated) {
          writeStorage(KEYS.TOKEN, null);
          writeStorage(KEYS.AUTH, false);
          notifyAuthChanged();
        }
        return {
          isAuthenticated: Boolean(data.isAuthenticated),
          hasOnboarded: Boolean(readStorage(KEYS.ONBOARDED, false)),
          user: data.user || EMPTY_USER,
        };
      },
      () => ({
        isAuthenticated: Boolean(readStorage(KEYS.AUTH, false)),
        hasOnboarded: Boolean(readStorage(KEYS.ONBOARDED, false)),
        user: readStorage(KEYS.USER, EMPTY_USER),
      })
    );
  },

  async completeOnboarding() {
    writeStorage(KEYS.ONBOARDED, true);
    return { ok: true };
  },

  async login({ email, password }) {
    if (!EMAIL_REGEX.test(String(email || "").trim()) || !password || password.length < 6) {
      throw new Error("Please enter a valid email address and a password of at least 6 characters.");
    }

    return withBackendFallback(
      async () => {
        const data = await requestBackend("/auth/login", {
          method: "POST",
          body: { email: email.trim(), password },
        });
        clearCachesIfAccountChanged(data.user);
        if (data.token) writeStorage(KEYS.TOKEN, data.token);
        if (data.user) writeStorage(KEYS.USER, data.user);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
        notifyAuthChanged();
        return { user: data.user };
      },
      () => {
        throw new Error("Cannot reach backend server. Make sure Quizo backend is running.");
      }
    );
  },

  async signup({ name, email, password }) {
    if (
      !name?.trim() ||
      !EMAIL_REGEX.test(String(email || "").trim()) ||
      !password ||
      password.length < 6
    ) {
      throw new Error("Complete all fields with a valid email address and 6+ character password.");
    }

    return withBackendFallback(
      async () => {
        const data = await requestBackend("/auth/signup", {
          method: "POST",
          body: { name: name.trim(), email: email.trim(), password },
        });
        clearCachesIfAccountChanged(data.user);
        if (data.token) writeStorage(KEYS.TOKEN, data.token);
        if (data.user) writeStorage(KEYS.USER, data.user);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
        notifyAuthChanged();
        return { user: data.user };
      },
      () => {
        throw new Error("Cannot reach backend server. Make sure Quizo backend is running.");
      }
    );
  },

  async loginWithFirebase(firebaseUser, firestoreProfile = null) {
    if (!firebaseUser?.uid) {
      throw new Error("Missing authenticated Firebase user.");
    }

    const existingSync = inFlightFirebaseSyncs.get(firebaseUser.uid);
    if (existingSync) {
      return existingSync;
    }

    const syncPromise = (async () => {
      const email = (firestoreProfile?.email || firebaseUser.email || "").trim().toLowerCase();
      const name = (
        firestoreProfile?.name ||
        firebaseUser.displayName ||
        (email ? email.split("@")[0] : "Quizo Learner")
      ).trim();
      const photoURL = firestoreProfile?.photoURL || firebaseUser.photoURL || "";

      const localProfile = {
        ...EMPTY_USER,
        id: `fb_${firebaseUser.uid}`,
        uid: firebaseUser.uid,
        name,
        email,
        rollNo: firestoreProfile?.rollNo || "",
        department: firestoreProfile?.department || "Learner",
        avatarUrl: photoURL,
        photoURL,
      };

      const idToken = await firebaseUser.getIdToken();

      try {
        const data = await requestBackend("/auth/firebase", {
          method: "POST",
          body: {
            idToken,
            uid: firebaseUser.uid,
            name,
            email,
            photoURL,
          },
        });
        const mergedUser = {
          ...localProfile,
          ...(data.user || {}),
          uid: firebaseUser.uid,
          avatarUrl: data.user?.avatarUrl || photoURL,
          photoURL: data.user?.photoURL || data.user?.avatarUrl || photoURL,
        };
        clearCachesIfAccountChanged(mergedUser);
        if (data.token) writeStorage(KEYS.TOKEN, data.token);
        writeStorage(KEYS.USER, mergedUser);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
        notifyAuthChanged();
        return { user: mergedUser, backendSynced: true };
      } catch (err) {
        if (err instanceof BackendApiError && err.status !== 404) {
          throw new Error(err.message);
        }
        const existingCached = readStorage(KEYS.USER, null);
        const sameAccount =
          existingCached &&
          (existingCached.uid === firebaseUser.uid ||
            (email && existingCached.email && existingCached.email.toLowerCase() === email));
        if (!sameAccount) {
          writeStorage(KEYS.TOKEN, null);
          clearCachesIfAccountChanged(localProfile);
        }
        const mergedFallback = sameAccount
          ? {
              ...existingCached,
              ...localProfile,
              stats: existingCached.stats || localProfile.stats,
            }
          : localProfile;
        writeStorage(KEYS.USER, mergedFallback);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
        notifyAuthChanged();
        return { user: mergedFallback, backendSynced: false };
      }
    })();

    inFlightFirebaseSyncs.set(firebaseUser.uid, syncPromise);
    try {
      return await syncPromise;
    } finally {
      inFlightFirebaseSyncs.delete(firebaseUser.uid);
    }
  },

  async syncRestoredFirebaseSession(firebaseUser, firestoreProfile = null) {
    if (!firebaseUser?.uid) return null;
    const cachedToken = readStorage(KEYS.TOKEN, "");
    const cachedUser = readStorage(KEYS.USER, null);
    const hasMatchingBackendSession =
      Boolean(cachedToken) &&
      cachedUser &&
      (cachedUser.uid === firebaseUser.uid ||
        (cachedUser.email &&
          firebaseUser.email &&
          cachedUser.email.toLowerCase() === firebaseUser.email.toLowerCase()));

    if (hasMatchingBackendSession) {
      const refreshed = {
        ...cachedUser,
        uid: firebaseUser.uid,
        name: firestoreProfile?.name || cachedUser.name || firebaseUser.displayName || "",
        email: firestoreProfile?.email || cachedUser.email || firebaseUser.email || "",
        avatarUrl:
          firestoreProfile?.photoURL || firebaseUser.photoURL || cachedUser.avatarUrl || "",
        photoURL:
          firestoreProfile?.photoURL || firebaseUser.photoURL || cachedUser.photoURL || "",
      };
      writeStorage(KEYS.USER, refreshed);
      writeStorage(KEYS.AUTH, true);
      return { user: refreshed, backendSynced: true };
    }

    return this.loginWithFirebase(firebaseUser, firestoreProfile);
  },

  hasStoredSession() {
    return Boolean(readStorage(KEYS.AUTH, false) && readStorage(KEYS.USER, null)?.email);
  },

  async requestPasswordReset(email) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error("Enter a valid email address to receive a reset code.");
    }

    return withBackendFallback(
      async () => {
        const data = await requestBackend("/auth/forgot-password", {
          method: "POST",
          body: { email: normalizedEmail },
        });
        if (!data?.delivered) {
          throw new BackendApiError(
            503,
            "Email delivery service is not configured on the backend yet. Add RESEND_API_KEY or EmailJS keys to quizo-backend and redeploy."
          );
        }
        return data;
      },
      () => {
        throw new Error(
          "Cannot reach the Quizo OTP service right now. Please check your connection and try again."
        );
      }
    );
  },

  async verifyResetOtp(otp, email = "") {
    const cleanedOtp = String(otp || "").replace(/\D/g, "");
    if (cleanedOtp.length < 4) {
      throw new Error("Enter all 4 digits of the verification code.");
    }

    return withBackendFallback(
      () =>
        requestBackend("/auth/verify-otp", {
          method: "POST",
          body: { email: String(email || "").trim().toLowerCase(), otp: cleanedOtp },
        }),
      () => {
        throw new Error(
          "Cannot reach the Quizo OTP verification service right now. Please try again."
        );
      }
    );
  },

  async resetPassword(newPassword, email = "", resetToken = "", currentPassword = "") {
    if (!newPassword || newPassword.length < 6) {
      throw new Error("New password must be at least 6 characters.");
    }

    return withBackendFallback(
      () =>
        requestBackend("/auth/reset-password", {
          method: "POST",
          body: {
            email: String(email || "").trim().toLowerCase(),
            newPassword,
            ...(resetToken ? { resetToken } : {}),
            ...(currentPassword ? { currentPassword } : {}),
          },
        }),
      () => {
        throw new Error("Cannot reach the Quizo server to update your password. Please try again.");
      }
    );
  },

  async logout() {
    try {
      await signOutFirebase().catch(() => {});
      await requestBackend("/auth/logout", { method: "POST" }).catch(() => {});
    } finally {
      writeStorage(KEYS.TOKEN, null);
      writeStorage(KEYS.USER, null);
      writeStorage(KEYS.AUTH, false);
      clearUserSessionCaches();
      notifyAuthChanged();
    }
    return { ok: true };
  },
};

export const userApi = {
  async getProfile() {
    const cached = readStorage(KEYS.USER, EMPTY_USER);
    return withBackendFallback(
      async () => {
        const profile = await requestBackend("/users/me");
        if (profile?.id) {
          const merged = {
            ...profile,
            uid: profile.uid || cached?.uid || "",
            avatarUrl: profile.avatarUrl || cached?.avatarUrl || cached?.photoURL || "",
            photoURL: profile.photoURL || profile.avatarUrl || cached?.photoURL || "",
          };
          writeStorage(KEYS.USER, merged);
          return merged;
        }
        return cached?.email ? cached : profile || EMPTY_USER;
      },
      () => cached || EMPTY_USER
    );
  },

  async updateProfile(patch) {
    const cached = readStorage(KEYS.USER, null);
    return withBackendFallback(
      async () => {
        const updated = await requestBackend("/users/me", {
          method: "PATCH",
          body: patch,
        });
        const merged = {
          ...(cached || {}),
          ...updated,
          uid: updated?.uid || cached?.uid || "",
          avatarUrl: updated?.avatarUrl ?? cached?.avatarUrl ?? "",
          photoURL: updated?.avatarUrl || updated?.photoURL || cached?.photoURL || "",
        };
        writeStorage(KEYS.USER, merged);
        return merged;
      },
      () => {
        throw new Error("Cannot reach backend server to save profile.");
      }
    );
  },
};

export const sessionApi = {
  async getActiveSessions() {
    return withBackendFallback(
      async () => {
        const sessions = await requestBackend("/sessions");
        writeStorage(KEYS.SESSIONS, sessions);
        return sessions;
      },
      () => readStorage(KEYS.SESSIONS, [])
    );
  },

  async clearActiveSessions() {
    const hosted = readStorage(KEYS.HOSTED_SESSIONS, {});
    const hostSecrets = {};
    for (const [sessionCode, record] of Object.entries(hosted || {})) {
      if (record?.hostSecret) {
        hostSecrets[sessionCode] = record.hostSecret;
      }
    }
    return withBackendFallback(
      async () => {
        const res = await requestBackend("/sessions/clear", {
          method: "POST",
          body: { hostSecrets },
        });
        const remaining = await requestBackend("/sessions").catch(() => []);
        writeStorage(KEYS.SESSIONS, remaining);
        return res;
      },
      () => {
        writeStorage(KEYS.SESSIONS, []);
        return { cleared: 0 };
      }
    );
  },

  async deleteSession(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    const hostRecord = this.getHostRecord(cleaned);
    const qs = hostRecord?.hostSecret
      ? `?hostSecret=${encodeURIComponent(hostRecord.hostSecret)}`
      : "";
    return withBackendFallback(
      async () => {
        const res = await requestBackend(`/sessions/${cleaned}${qs}`, { method: "DELETE" });
        const sessions = readStorage(KEYS.SESSIONS, []);
        writeStorage(KEYS.SESSIONS, sessions.filter((s) => s.code !== cleaned));
        return res;
      },
      () => {
        const sessions = readStorage(KEYS.SESSIONS, []);
        writeStorage(KEYS.SESSIONS, sessions.filter((s) => s.code !== cleaned));
        return { deleted: true, code: cleaned };
      }
    );
  },

  async updateSession(code, payload) {
    const cleaned = String(code || "").replace(/\D/g, "");
    const hostRecord = this.getHostRecord(cleaned);
    return withBackendFallback(
      async () => {
        const updated = await requestBackend(`/sessions/${cleaned}`, {
          method: "PATCH",
          body: {
            ...payload,
            hostSecret: hostRecord?.hostSecret || "",
          },
        });
        const hosted = readStorage(KEYS.HOSTED_SESSIONS, {});
        if (hosted[cleaned] && updated.code && updated.code !== cleaned) {
          hosted[updated.code] = hosted[cleaned];
          writeStorage(KEYS.HOSTED_SESSIONS, hosted);
        }
        const sessions = readStorage(KEYS.SESSIONS, []);
        writeStorage(KEYS.SESSIONS, [
          updated,
          ...sessions.filter((s) => s.code !== cleaned && s.code !== updated.code),
        ]);
        return updated;
      },
      () => {
        throw new Error("Cannot reach backend server to update your session.");
      }
    );
  },

  async fetchTopicKnowledge(topic) {
    return withBackendFallback(
      () =>
        requestBackend("/sessions/topic-knowledge", {
          method: "POST",
          body: { topic: String(topic || "").trim() },
        }),
      () => ({ found: false, topic, title: topic, text: "", relatedTopics: [] })
    );
  },

  async getSessionByCode(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("Enter a valid 6-digit session code.");
    }
    return withBackendFallback(
      () => requestBackend(`/sessions/${cleaned}`),
      () => {
        const sessions = readStorage(KEYS.SESSIONS, []);
        const match = sessions.find((s) => s.code === cleaned);
        if (!match) {
          throw new Error(
            `No live room found for code ${cleaned}. Check the 6-digit session code and try again.`
          );
        }
        return match;
      }
    );
  },

  getHostRecord(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) return null;
    const hosted = readStorage(KEYS.HOSTED_SESSIONS, {});
    return hosted[cleaned] || null;
  },

  getJoinedParticipant(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) return null;
    const joined = readStorage(KEYS.JOINED_PARTICIPANTS, {});
    return joined[cleaned] || null;
  },

  isCurrentUserHost(session, currentUser = null) {
    if (!session) return false;
    const user = currentUser || readStorage(KEYS.USER, null);
    const hostRecord = this.getHostRecord(session.code);
    if (hostRecord?.hostSecret) {
      if (!user?.id || !hostRecord.hostId || hostRecord.hostId === user.id) {
        if (!session.hostId || !hostRecord.hostId || hostRecord.hostId === session.hostId) {
          return true;
        }
      }
    }
    if (hostRecord?.hostId && session.hostId && hostRecord.hostId === session.hostId) {
      if (!user?.id || user.id === hostRecord.hostId) {
        return true;
      }
    }
    if (user?.id && session.hostId && user.id === session.hostId) {
      return true;
    }
    if (
      user?.email &&
      session.hostEmail &&
      user.email.toLowerCase() === session.hostEmail.toLowerCase()
    ) {
      return true;
    }
    return false;
  },

  async joinSession({ code, name, rollNo }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("Enter a valid 6-digit session code.");
    }
    const cachedUser = readStorage(KEYS.USER, null);
    const existingJoined = this.getJoinedParticipant(cleaned);
    return withBackendFallback(
      async () => {
        const joined = await requestBackend(`/sessions/${cleaned}/join`, {
          method: "POST",
          body: {
            name: String(name || cachedUser?.name || "").trim(),
            rollNo: String(rollNo || cachedUser?.rollNo || "").trim(),
            email: cachedUser?.email || "",
            avatarUrl: cachedUser?.avatarUrl || cachedUser?.photoURL || "",
            participantId: cachedUser?.id || existingJoined?.id || "",
          },
        });
        if (joined?.participantId) {
          const map = readStorage(KEYS.JOINED_PARTICIPANTS, {});
          map[cleaned] = {
            id: joined.participantId,
            name: String(name || cachedUser?.name || "").trim(),
          };
          writeStorage(KEYS.JOINED_PARTICIPANTS, map);
        }
        return joined;
      },
      () => {
        throw new Error("Cannot reach backend server to join session.");
      }
    );
  },

  async startSession(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("Valid session code is required.");
    }
    const hostRecord = this.getHostRecord(cleaned);
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/start`, {
          method: "POST",
          body: {
            hostSecret: hostRecord?.hostSecret || "",
          },
        }),
      () => {
        throw new Error("Cannot reach backend server to start the quiz session.");
      }
    );
  },

  async endSession(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("Valid session code is required.");
    }
    const hostRecord = this.getHostRecord(cleaned);
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/end`, {
          method: "POST",
          body: {
            hostSecret: hostRecord?.hostSecret || "",
          },
        }),
      () => {
        throw new Error("Cannot reach backend server to end the quiz session.");
      }
    );
  },

  async setParticipantReady({ code, ready, participantId = "", name = "" }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) return null;
    const cachedUser = readStorage(KEYS.USER, null);
    const existingJoined = this.getJoinedParticipant(cleaned);
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/ready`, {
          method: "POST",
          body: {
            ready: Boolean(ready),
            participantId: participantId || existingJoined?.id || cachedUser?.id || "",
            name: name || existingJoined?.name || cachedUser?.name || "",
          },
        }),
      () => null
    );
  },

  async createSession(payload) {
    const cachedUser = readStorage(KEYS.USER, null);
    return withBackendFallback(
      async () => {
        const created = await requestBackend("/sessions", {
          method: "POST",
          body: {
            hostName: cachedUser?.name || "",
            hostEmail: cachedUser?.email || "",
            ...payload,
          },
        });
        if (created?.code) {
          const hosted = readStorage(KEYS.HOSTED_SESSIONS, {});
          hosted[created.code] = {
            hostId: created.hostId || cachedUser?.id || "",
            hostSecret: created.hostSecret || "",
          };
          writeStorage(KEYS.HOSTED_SESSIONS, hosted);
        }
        const sessions = readStorage(KEYS.SESSIONS, []);
        writeStorage(KEYS.SESSIONS, [created, ...sessions.filter((s) => s.code !== created.code)]);
        return created;
      },
      () => {
        throw new Error("Cannot reach backend server to save your session.");
      }
    );
  },

  async submitQuizResult({ code, score, accuracy, maxStreak, answers }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    const cachedUser = readStorage(KEYS.USER, null);
    const joined = this.getJoinedParticipant(cleaned);
    return withBackendFallback(
      async () => {
        const result = await requestBackend(`/sessions/${cleaned}/results`, {
          method: "POST",
          body: {
            score,
            accuracy,
            maxStreak,
            answers,
            playerName: joined?.name || cachedUser?.name || "",
            participantId: joined?.id || cachedUser?.id || "",
            rollNo: cachedUser?.rollNo || "",
            avatarUrl: cachedUser?.avatarUrl || cachedUser?.photoURL || "",
          },
        });
        writeStorage(KEYS.LAST_RESULT, result);
        return result;
      },
      () => {
        throw new Error("Cannot reach backend server to save quiz results.");
      }
    );
  },

  async getLastResult(code, explicitParticipantId = "") {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("No quiz session code provided.");
    }
    const cachedUser = readStorage(KEYS.USER, null);
    const joined = this.getJoinedParticipant(cleaned);
    const targetPlayerId = explicitParticipantId || joined?.id || cachedUser?.id || "";
    const qs = targetPlayerId ? `?participantId=${encodeURIComponent(targetPlayerId)}` : "";

    return withBackendFallback(
      async () => {
        const res = await requestBackend(`/sessions/${cleaned}/results${qs}`);
        const saved = readStorage(KEYS.LAST_RESULT, null);
        // Preserve this player's own submitted answers when polling live multi-player leaderboards
        if (
          saved &&
          saved.code === cleaned &&
          (!saved.participantId || !targetPlayerId || saved.participantId === targetPlayerId) &&
          Array.isArray(saved.answers) &&
          saved.answers.length > 0
        ) {
          return {
            ...res,
            answers: saved.answers,
          };
        }
        return res;
      },
      () => {
        const saved = readStorage(KEYS.LAST_RESULT, null);
        if (saved && saved.code === cleaned) return saved;
        throw new Error("No quiz results found for this session yet.");
      }
    );
  },

  async votePoll({ code, questionId, optionId }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    const cachedUser = readStorage(KEYS.USER, null);
    const joined = this.getJoinedParticipant(cleaned);
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/vote`, {
          method: "POST",
          body: {
            questionId,
            optionId,
            participantId: cachedUser?.id || joined?.id || "",
          },
        }),
      () => {
        throw new Error("Cannot reach backend server to record vote.");
      }
    );
  },

  async getHistory() {
    return withBackendFallback(
      async () => {
        const items = await requestBackend("/sessions/history");
        writeStorage(KEYS.HISTORY, items);
        return items;
      },
      () => readStorage(KEYS.HISTORY, [])
    );
  },
};

export const notificationsApi = {
  async list() {
    return withBackendFallback(
      async () => {
        const items = await requestBackend("/notifications");
        writeStorage(KEYS.NOTIFICATIONS, items);
        return items;
      },
      () => readStorage(KEYS.NOTIFICATIONS, [])
    );
  },

  async sendReminder(payload = {}) {
    return withBackendFallback(
      async () => {
        const created = await requestBackend("/notifications/reminder", {
          method: "POST",
          body: payload,
        });
        const existing = readStorage(KEYS.NOTIFICATIONS, []);
        writeStorage(KEYS.NOTIFICATIONS, [created, ...existing.filter((n) => n.id !== created.id)]);
        return created;
      },
      () => null
    );
  },

  async markAllRead() {
    return withBackendFallback(
      async () => {
        const items = await requestBackend("/notifications/read-all", { method: "POST" });
        writeStorage(KEYS.NOTIFICATIONS, items);
        return items;
      },
      () => {
        const cached = readStorage(KEYS.NOTIFICATIONS, []).map((n) => ({ ...n, unread: false }));
        writeStorage(KEYS.NOTIFICATIONS, cached);
        return cached;
      }
    );
  },

  async markOneRead(id) {
    return withBackendFallback(
      async () => {
        const items = await requestBackend(`/notifications/${encodeURIComponent(id)}/read`, {
          method: "POST",
        });
        writeStorage(KEYS.NOTIFICATIONS, items);
        return items;
      },
      () => {
        const cached = readStorage(KEYS.NOTIFICATIONS, []).map((n) =>
          n.id === id ? { ...n, unread: false } : n
        );
        writeStorage(KEYS.NOTIFICATIONS, cached);
        return cached;
      }
    );
  },
};

export const dailyChallengeApi = {
  async getToday() {
    return requestBackend("/daily-challenge/today");
  },

  async submit(payload) {
    return requestBackend("/daily-challenge/submit", {
      method: "POST",
      body: payload,
    });
  },
};

export const bookmarkApi = {
  async list() {
    return withBackendFallback(
      () => requestBackend("/bookmarks"),
      () => []
    );
  },

  async save(payload) {
    return requestBackend("/bookmarks", {
      method: "POST",
      body: payload,
    });
  },

  async remove(id) {
    return requestBackend(`/bookmarks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

export const battleApi = {
  async list() {
    return withBackendFallback(
      () => requestBackend("/battles"),
      () => []
    );
  },

  async getByCode(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) throw new Error("Enter a valid 6-digit battle code.");
    return requestBackend(`/battles/${cleaned}`);
  },

  async create(payload) {
    return requestBackend("/battles", {
      method: "POST",
      body: payload,
    });
  },

  async join(code, name) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) throw new Error("Enter a valid 6-digit battle code.");
    return requestBackend(`/battles/${cleaned}/join`, {
      method: "POST",
      body: { name },
    });
  },

  async start(code, playerId = "") {
    const cleaned = String(code || "").replace(/\D/g, "");
    return requestBackend(`/battles/${cleaned}/start`, {
      method: "POST",
      body: playerId ? { playerId } : {},
    });
  },

  async submitAnswer(code, payload) {
    const cleaned = String(code || "").replace(/\D/g, "");
    return requestBackend(`/battles/${cleaned}/answer`, {
      method: "POST",
      body: payload,
    });
  },
};

export const rankingApi = {
  async list() {
    return withBackendFallback(
      () => requestBackend("/rankings"),
      () => []
    );
  },
};
