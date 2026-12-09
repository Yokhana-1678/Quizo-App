"use client";

import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

const REMINDER_KEY = "quizo_daily_reminder_v1";
const PROMPTED_KEY = "quizo_notif_prompted_v1";

export const DAILY_REMINDER_CHANNEL_ID = "quizo_daily_reminders";
export const DAILY_REMINDER_NOTIFICATION_ID = 7001;

export const DEFAULT_REMINDER_SETTINGS = {
  enabled: true,
  time: "09:00",
  streakAlerts: true,
  quizAlerts: true,
  lastSentDate: "",
};

let channelReadyPromise = null;

export function isNativeNotificationPlatform() {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

export function readReminderSettings() {
  if (typeof window === "undefined") return { ...DEFAULT_REMINDER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(REMINDER_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_REMINDER_SETTINGS,
      ...parsed,
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      time:
        typeof parsed.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.time)
          ? parsed.time
          : "09:00",
      streakAlerts: parsed.streakAlerts !== false,
      quizAlerts: parsed.quizAlerts !== false,
    };
  } catch {
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
}

export function writeReminderSettings(patch, { silent = false } = {}) {
  const next = { ...readReminderSettings(), ...patch };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(REMINDER_KEY, JSON.stringify(next));
      if (!silent) {
        window.dispatchEvent(new CustomEvent("quizo-reminder-updated", { detail: next }));
      }
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function hasAutoPromptedNotifications() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(PROMPTED_KEY) === "1";
  } catch {
    return true;
  }
}

export function markAutoPromptedNotifications() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROMPTED_KEY, "1");
  } catch {
    // Ignore storage errors
  }
}

function normalizeCapacitorPermission(display) {
  if (display === "granted") return "granted";
  if (display === "denied") return "denied";
  return "default";
}

/**
 * Synchronous permission hint for initial render.
 * Use checkPhoneNotificationPermission() for the authoritative native Android/iOS status.
 */
export function getNotificationPermission() {
  if (typeof window === "undefined") return "default";
  if (isNativeNotificationPlatform()) {
    return "default";
  }
  if (!("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

/**
 * Authoritative async permission check across Native Android/iOS (Capacitor) and Web/PWA.
 */
export async function checkPhoneNotificationPermission() {
  if (typeof window === "undefined") return "default";
  if (isNativeNotificationPlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      return normalizeCapacitorPermission(status?.display);
    } catch {
      return "default";
    }
  }
  if (!("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

/**
 * Ensure high-importance Android notification channel exists (heads-up banner, sound, vibration, lock-screen).
 */
export async function ensureNativeNotificationChannel() {
  if (!isNativeNotificationPlatform() || Capacitor.getPlatform() !== "android") {
    return;
  }
  if (!channelReadyPromise) {
    channelReadyPromise = LocalNotifications.createChannel({
      id: DAILY_REMINDER_CHANNEL_ID,
      name: "Daily Quiz & Streak Reminders",
      description: "Daily reminders to play quizzes, protect your streak, and join live sessions.",
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: "#FF7A00",
    }).catch(() => {
      channelReadyPromise = null;
    });
  }
  await channelReadyPromise;
}

export async function registerReminderServiceWorker() {
  if (typeof window === "undefined" || isNativeNotificationPlatform() || !("serviceWorker" in navigator)) {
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
  if (typeof window === "undefined") return "unsupported";

  if (isNativeNotificationPlatform()) {
    try {
      await ensureNativeNotificationChannel();
      const current = await LocalNotifications.checkPermissions();
      if (current?.display === "granted") {
        return "granted";
      }
      const requested = await LocalNotifications.requestPermissions();
      return normalizeCapacitorPermission(requested?.display);
    } catch {
      return "denied";
    }
  }

  if (!("Notification" in window)) {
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

export async function checkExactAlarmPermission() {
  if (!isNativeNotificationPlatform() || Capacitor.getPlatform() !== "android") {
    return "granted";
  }
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res?.exact_alarm === "granted" ? "granted" : "denied";
  } catch {
    return "granted";
  }
}

export async function openExactAlarmSettings() {
  if (!isNativeNotificationPlatform() || Capacitor.getPlatform() !== "android") {
    return "granted";
  }
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res?.exact_alarm === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

function parseTimeHHMM(hhmm = "09:00") {
  const [hStr, mStr] = String(hhmm || "09:00").split(":");
  const hour = Math.min(23, Math.max(0, parseInt(hStr, 10) || 9));
  const minute = Math.min(59, Math.max(0, parseInt(mStr, 10) || 0));
  return { hour, minute };
}

export function buildDailyReminderCopy(
  settings = readReminderSettings(),
  { streakDays = 0, daysLeft = 0, liveCount = 0 } = {}
) {
  const safeStreak = Number(streakDays) || 0;
  const safeDaysLeft = Number(daysLeft) || 0;
  const safeLive = Number(liveCount) || 0;

  const parts = [];
  if (settings.streakAlerts !== false) {
    parts.push(
      safeStreak > 0
        ? `Keep your ${safeStreak}-day streak alive (${safeDaysLeft}d left in your 7-day window)!`
        : "Play today's quiz to start your 7-day streak!"
    );
  }
  if (settings.quizAlerts !== false) {
    parts.push(
      safeLive > 0
        ? `${safeLive} live ${safeLive === 1 ? "session is" : "sessions are"} waiting for you.`
        : "Take the Daily Challenge or join a live quiz on Quizo."
    );
  }

  return {
    title:
      safeStreak > 0
        ? `Quizo Daily Streak: ${safeStreak} ${safeStreak === 1 ? "Day" : "Days"}`
        : "Time for your Daily Quizo!",
    body: parts.join(" ") || "Take a quick quiz today to sharpen your skills and build your streak!",
  };
}

/**
 * Schedule or cancel the native Android/iOS repeating daily phone notification.
 * Runs via OS AlarmManager (RTC_WAKEUP + allowWhileIdle) so it fires every day
 * at the exact chosen hour & minute even when the app is closed or after reboot.
 */
export async function syncNativeDailyReminderSchedule(
  settings = readReminderSettings(),
  { streakDays = 0, daysLeft = 0, liveCount = 0, promptExactAlarm = false } = {}
) {
  if (!isNativeNotificationPlatform()) {
    return { native: false, scheduled: false };
  }

  try {
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_REMINDER_NOTIFICATION_ID }],
    }).catch(() => {});

    if (!settings.enabled) {
      return { native: true, scheduled: false, cancelled: true };
    }

    const permission = await checkPhoneNotificationPermission();
    if (permission !== "granted") {
      return { native: true, scheduled: false, permission };
    }

    await ensureNativeNotificationChannel();

    const { hour, minute } = parseTimeHHMM(settings.time);
    const exactStatus = await checkExactAlarmPermission();
    const copy = buildDailyReminderCopy(settings, { streakDays, daysLeft, liveCount });

    const result = await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_REMINDER_NOTIFICATION_ID,
          title: copy.title,
          body: copy.body,
          largeBody: copy.body,
          summaryText: "Daily Reminder",
          channelId: DAILY_REMINDER_CHANNEL_ID,
          smallIcon: "ic_stat_quizo",
          iconColor: "#FF7A00",
          autoCancel: true,
          foreground: true,
          isExactNotification: exactStatus === "granted" || promptExactAlarm,
          isExactMandatory: false,
          extra: {
            url: "/daily-challenge",
            type: "daily-reminder",
          },
          schedule: {
            on: {
              hour,
              minute,
              second: 0,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    });

    return {
      native: true,
      scheduled: true,
      exact: !result?.warning,
      hour,
      minute,
    };
  } catch (err) {
    console.warn("[Quizo DailyReminder] Native schedule failed:", err);
    return { native: true, scheduled: false, error: err?.message || "Schedule failed" };
  }
}

/**
 * Show an immediate phone / browser notification right now.
 * - On Capacitor Android/iOS: posts a native heads-up notification via LocalNotifications.
 * - On Web/PWA: uses ServiceWorkerRegistration.showNotification, falling back to window.Notification.
 */
export async function showPhoneNotification({
  title,
  body,
  url = "/home",
  tag = "quizo-daily-reminder",
}) {
  if (typeof window === "undefined") {
    return false;
  }

  if (isNativeNotificationPlatform()) {
    try {
      const permission = await checkPhoneNotificationPermission();
      if (permission !== "granted") {
        return false;
      }
      await ensureNativeNotificationChannel();
      // Deterministic positive 32-bit int ID distinct from the daily repeating ID (7001)
      const instantId = 8000 + (Math.floor(Date.now() % 1000000));
      await LocalNotifications.schedule({
        notifications: [
          {
            id: instantId,
            title: String(title || "Quizo"),
            body: String(body || "Time for a quick quiz!"),
            largeBody: String(body || "Time for a quick quiz!"),
            summaryText: "Quizo",
            channelId: DAILY_REMINDER_CHANNEL_ID,
            smallIcon: "ic_stat_quizo",
            iconColor: "#FF7A00",
            autoCancel: true,
            foreground: true,
            extra: { url, tag },
          },
        ],
      });
      return true;
    } catch (err) {
      console.warn("[Quizo DailyReminder] Native instant notification failed:", err);
      return false;
    }
  }

  if (!("Notification" in window) || window.Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration()) || (await registerReminderServiceWorker());
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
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
    const notif = new window.Notification(title, {
      body,
      icon: "/icon-192.png",
      tag,
    });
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
