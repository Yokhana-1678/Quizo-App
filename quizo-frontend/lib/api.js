/**
 * Quizo API Layer — Connected to Quizo Backend (http://localhost:5000/api) + Neon Postgres
 * Uses real REST API endpoints backed by Neon Lakebase Postgres with automatic JWT auth headers.
 * Contains zero default/seed mock data — all records come strictly from user input.
 */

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
  RESET_OTP: "quizo_reset_otp_v1",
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
      try {
        const res = await fetch(`${base}${path}`, {
          method,
          headers,
          cache: "no-store",
          body: body !== undefined ? JSON.stringify(body) : undefined,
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

function generateFourDigitCode() {
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(1000 + (arr[0] % 9000));
  }
  return String(Math.floor(1000 + Math.random() * 9000));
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
        if (data.user) {
          writeStorage(KEYS.USER, data.user);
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
        if (data.token) writeStorage(KEYS.TOKEN, data.token);
        if (data.user) writeStorage(KEYS.USER, data.user);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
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
        if (data.token) writeStorage(KEYS.TOKEN, data.token);
        if (data.user) writeStorage(KEYS.USER, data.user);
        writeStorage(KEYS.AUTH, true);
        writeStorage(KEYS.ONBOARDED, true);
        return { user: data.user };
      },
      () => {
        throw new Error("Cannot reach backend server. Make sure Quizo backend is running.");
      }
    );
  },

  async requestPasswordReset(email) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error("Enter a valid email address to receive a reset code.");
    }

    return withBackendFallback(
      () =>
        requestBackend("/auth/forgot-password", {
          method: "POST",
          body: { email: normalizedEmail },
        }),
      () => {
        const code = generateFourDigitCode();
        const expiresAt = Date.now() + 5 * 60 * 1000;
        writeStorage(KEYS.RESET_OTP, {
          email: normalizedEmail,
          code,
          expiresAt,
          verified: false,
        });
        return {
          sentTo: normalizedEmail,
          delivered: false,
          provider: "offline-demo",
          expiresAt,
          demoCode: code,
        };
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
        const stored = readStorage(KEYS.RESET_OTP, null);
        if (!stored || !stored.code) {
          throw new Error("No active reset code found. Please request a new code.");
        }
        if (Date.now() > stored.expiresAt) {
          throw new Error("This reset code has expired. Tap Resend Code to get a new one.");
        }
        if (cleanedOtp !== stored.code) {
          throw new Error("Incorrect 4-digit code. Please check your email and try again.");
        }
        writeStorage(KEYS.RESET_OTP, { ...stored, verified: true });
        return { verified: true };
      }
    );
  },

  async resetPassword(newPassword, email = "") {
    if (!newPassword || newPassword.length < 6) {
      throw new Error("New password must be at least 6 characters.");
    }

    return withBackendFallback(
      () =>
        requestBackend("/auth/reset-password", {
          method: "POST",
          body: { email: String(email || "").trim().toLowerCase(), newPassword },
        }),
      () => {
        writeStorage(KEYS.RESET_OTP, null);
        return { ok: true };
      }
    );
  },

  async logout() {
    return withBackendFallback(
      async () => {
        await requestBackend("/auth/logout", { method: "POST" });
        writeStorage(KEYS.TOKEN, null);
        writeStorage(KEYS.USER, null);
        writeStorage(KEYS.AUTH, false);
        return { ok: true };
      },
      () => {
        writeStorage(KEYS.TOKEN, null);
        writeStorage(KEYS.USER, null);
        writeStorage(KEYS.AUTH, false);
        return { ok: true };
      }
    );
  },
};

export const userApi = {
  async getProfile() {
    return withBackendFallback(
      async () => {
        const profile = await requestBackend("/users/me");
        if (profile?.id) {
          writeStorage(KEYS.USER, profile);
        }
        return profile || EMPTY_USER;
      },
      () => readStorage(KEYS.USER, EMPTY_USER)
    );
  },

  async updateProfile(patch) {
    return withBackendFallback(
      async () => {
        const updated = await requestBackend("/users/me", {
          method: "PATCH",
          body: patch,
        });
        writeStorage(KEYS.USER, updated);
        return updated;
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
    return withBackendFallback(
      async () => {
        const res = await requestBackend("/sessions/clear", { method: "POST" });
        writeStorage(KEYS.SESSIONS, []);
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
    return withBackendFallback(
      async () => {
        const res = await requestBackend(`/sessions/${cleaned}`, { method: "DELETE" });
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
    return withBackendFallback(
      async () => {
        const updated = await requestBackend(`/sessions/${cleaned}`, {
          method: "PATCH",
          body: payload,
        });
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

  async joinSession({ code, name, rollNo }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("Enter a valid 6-digit session code.");
    }
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/join`, {
          method: "POST",
          body: { name, rollNo },
        }),
      () => {
        throw new Error("Cannot reach backend server to join session.");
      }
    );
  },

  async createSession(payload) {
    return withBackendFallback(
      async () => {
        const created = await requestBackend("/sessions", {
          method: "POST",
          body: payload,
        });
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
    return withBackendFallback(
      async () => {
        const result = await requestBackend(`/sessions/${cleaned}/results`, {
          method: "POST",
          body: { score, accuracy, maxStreak, answers },
        });
        writeStorage(KEYS.LAST_RESULT, result);
        return result;
      },
      () => {
        throw new Error("Cannot reach backend server to save quiz results.");
      }
    );
  },

  async getLastResult(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    if (!cleaned) {
      throw new Error("No quiz session code provided.");
    }
    return withBackendFallback(
      () => requestBackend(`/sessions/${cleaned}/results`),
      () => {
        const saved = readStorage(KEYS.LAST_RESULT, null);
        if (saved && saved.code === cleaned) return saved;
        throw new Error("No quiz results found for this session yet.");
      }
    );
  },

  async votePoll({ code, questionId, optionId }) {
    const cleaned = String(code || "").replace(/\D/g, "");
    return withBackendFallback(
      () =>
        requestBackend(`/sessions/${cleaned}/vote`, {
          method: "POST",
          body: { questionId, optionId },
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
      () => []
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
      () => []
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

  async start(code) {
    const cleaned = String(code || "").replace(/\D/g, "");
    return requestBackend(`/battles/${cleaned}/start`, {
      method: "POST",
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
