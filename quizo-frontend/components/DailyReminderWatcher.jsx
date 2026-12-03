"use client";

import { useEffect } from "react";
import { notificationsApi, sessionApi, userApi } from "@/lib/api";
import {
  getLocalDateKey,
  getLocalHHMM,
  getNotificationPermission,
  readReminderSettings,
  registerReminderServiceWorker,
  showPhoneNotification,
  writeReminderSettings,
} from "@/lib/dailyReminder";

/**
 * Lightweight background watcher mounted once in RootLayout.
 * When Daily Reminder is ON, checks every 30s and dispatches the user's scheduled
 * daily streak & quiz attendance phone notification + Neon Postgres Alert once per day.
 */
export function DailyReminderWatcher() {
  useEffect(() => {
    let active = true;
    const settings = readReminderSettings();
    if (settings.enabled) {
      registerReminderServiceWorker();
    }

    const checkAndFireDailyReminder = async () => {
      if (!active) return;
      const current = readReminderSettings();
      if (!current.enabled) return;

      const todayKey = getLocalDateKey();
      if (current.lastSentDate === todayKey) return;

      const nowHHMM = getLocalHHMM();
      if (nowHHMM < current.time) return;

      // Mark sent for today immediately to avoid duplicate firing
      writeReminderSettings({ lastSentDate: todayKey });

      try {
        const [profile, sessions] = await Promise.all([
          userApi.getProfile().catch(() => null),
          sessionApi.getActiveSessions().catch(() => []),
        ]);

        const streakDays = Number(profile?.stats?.currentStreakDays ?? 0);
        const daysLeft = Number(profile?.stats?.daysUntilExpiry ?? 0);
        const liveCount = Array.isArray(sessions) ? sessions.length : 0;

        const parts = [];
        if (current.streakAlerts) {
          parts.push(
            streakDays > 0
              ? `Current Streak: ${streakDays} ${streakDays === 1 ? "day" : "days"} (${daysLeft}d left in your 7-day window).`
              : "Start your 7-day quiz streak today!"
          );
        }
        if (current.quizAlerts) {
          parts.push(
            liveCount > 0
              ? `${liveCount} live ${liveCount === 1 ? "session is" : "sessions are"} ready to attend.`
              : "Join or create a quiz session to stay sharp."
          );
        }

        const title =
          streakDays > 0
            ? `Quizo Daily Streak: ${streakDays} ${streakDays === 1 ? "Day" : "Days"}`
            : "Quizo Daily Quiz Reminder";
        const body = parts.join(" ") || "Take part in a quiz today to maintain your streak!";

        if (getNotificationPermission() === "granted") {
          await showPhoneNotification({
            title,
            body,
            url: "/home",
            tag: `quizo-daily-${todayKey}`,
          });
        }

        await notificationsApi
          .sendReminder({
            title,
            body,
            streakDays,
            daysLeft,
            type: "system",
          })
          .catch(() => {});
      } catch {
        // Ignore transient offline errors
      }
    };

    checkAndFireDailyReminder();
    const interval = setInterval(checkAndFireDailyReminder, 30_000);
    window.addEventListener("quizo-reminder-updated", checkAndFireDailyReminder);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("quizo-reminder-updated", checkAndFireDailyReminder);
    };
  }, []);

  return null;
}
