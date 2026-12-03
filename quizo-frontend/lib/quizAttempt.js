/**
 * Persistent client-side Quiz Attempt & Pause/Resume state across screens
 * Uses localStorage (with in-memory fallback) so paused quizzes can be resumed
 * anytime from Home -> Active Sessions even after exiting or closing the app.
 */

const MEMORY_STORE = {};
const KEY_PREFIX = "quizo_attempt_v2_";

function storageKey(code) {
  return `${KEY_PREFIX}${String(code || "default").replace(/\D/g, "") || "default"}`;
}

function makeFreshAttempt(code) {
  return {
    code: String(code || ""),
    title: "",
    totalQuestions: 0,
    currentQuestionIndex: 0,
    remainingSeconds: null,
    selectedIdx: null,
    paused: false,
    updatedAt: Date.now(),
    score: 0,
    streak: 0,
    maxStreak: 0,
    answersByIndex: {},
  };
}

export function getQuizAttempt(code) {
  const key = storageKey(code);
  try {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
      if (raw) {
        return { ...makeFreshAttempt(code), ...JSON.parse(raw) };
      }
    }
  } catch {
    // Fallback to in-memory store
  }
  return MEMORY_STORE[key] || makeFreshAttempt(code);
}

export function saveQuizAttempt(code, attempt) {
  const key = storageKey(code);
  const next = {
    ...makeFreshAttempt(code),
    ...attempt,
    code: String(code || ""),
    updatedAt: Date.now(),
  };
  MEMORY_STORE[key] = next;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota restrictions
  }
  return next;
}

export function pauseQuizAttempt(code, patch = {}) {
  const current = getQuizAttempt(code);
  return saveQuizAttempt(code, {
    ...current,
    ...patch,
    paused: true,
    updatedAt: Date.now(),
  });
}

export function clearQuizAttempt(code) {
  const key = storageKey(code);
  delete MEMORY_STORE[key];
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function resetQuizAttempt(code) {
  const key = storageKey(code);
  const fresh = makeFreshAttempt(code);
  MEMORY_STORE[key] = fresh;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
  return fresh;
}

/** Return a map { [code]: attempt } for all paused/in-progress quizzes */
export function getAllPausedAttempts() {
  const map = {};
  try {
    if (typeof window !== "undefined") {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k || !k.startsWith(KEY_PREFIX)) continue;
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.code && parsed.paused) {
          map[String(parsed.code)] = parsed;
        }
      }
    }
  } catch {
    // Fallback to memory store
  }
  for (const [k, val] of Object.entries(MEMORY_STORE)) {
    if (k.startsWith(KEY_PREFIX) && val?.code && val.paused) {
      map[String(val.code)] = val;
    }
  }
  return map;
}

export function clearAllQuizAttempts() {
  for (const k of Object.keys(MEMORY_STORE)) {
    if (k.startsWith(KEY_PREFIX)) delete MEMORY_STORE[k];
  }
  try {
    if (typeof window !== "undefined") {
      const toRemove = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith(KEY_PREFIX) || k.startsWith("quizo_attempt_v1_"))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // Ignore
  }
}
