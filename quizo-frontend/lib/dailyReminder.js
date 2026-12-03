"use client";

const REMINDER_KEY = "quizo_daily_reminder_v1";

export const DEFAULT_REMINDER_SETTINGS = {
  enabled: false,
  time: "09:00",
  streakAlerts: true,
  quizAlerts: true,
  lastSentDate: "",
};

export function readReminderSettings() {
  if (typeof window === "undefined") return { ...DEFAULT_REMINDER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(REMINDER_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_REMINDER_SETTINGS,
      ...parsed,
      enabled: Boolean(parsed.enabled),
      time: typeof parsed.time === "string" && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : "09:00",
      streakAlerts: parsed.streakAlerts !== false,
      quizAlerts: parsed.quizAlerts !== false,
    };
  } catch {
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
}

export function writeReminderSettings(patch) {
  const next = { ...readReminderSettings(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(REMINDER_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("quizo-reminder-updated", { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function getNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

export async function registerReminderServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    return registration;
  } catch {
    return null;
  }
}

export async function requestPhoneNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  await registerReminderServiceWorker();
  if (window.Notification.permission === "granted") {
    return "granted";
  }
  if (window.Notification.permission === "denied") {
    return "denied";
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return "denied";
  }
}

/**
 * Show a native phone / browser notification.
 * Uses ServiceWorkerRegistration.showNotification first (required on Android Chrome / mobile PWAs),
 * falling back cleanly to window.Notification on desktop browsers.
 */
export async function showPhoneNotification({
  title,
  body,
  url = "/home",
  tag = "quizo-daily-reminder",
}) {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (window.Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration()) || (await registerReminderServiceWorker());
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          tag,
          renotify: true,
          vibrate: [120, 60, 120],
          data: { url },
        });
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor below
  }

  try {
    const notif = new window.Notification(title, { body, tag });
    notif.onclick = () => {
      window.focus();
      if (url && window.location.pathname !== url) {
        window.location.href = url;
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function formatTime12h(hhmm = "09:00") {
  const [hStr, mStr] = String(hhmm || "09:00").split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return "9:00 AM";
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalHHMM(date = new Date()) {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}
