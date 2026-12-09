"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LocalNotifications } from "@capacitor/local-notifications";
import { authApi, notificationsApi, sessionApi, userApi } from "@/lib/api";
import {
  buildDailyReminderCopy,
  checkPhoneNotificationPermission,
  ensureNativeNotificationChannel,
  getLocalDateKey,
  getLocalHHMM,
  hasAutoPromptedNotifications,
  isNativeNotificationPlatform,
  markAutoPromptedNotifications,
  readReminderSettings,
  registerReminderServiceWorker,
  requestPhoneNotificationPermission,
  showPhoneNotification,
  syncNativeDailyReminderSchedule,
  writeReminderSettings,
} from "@/lib/dailyReminder";

/**
 * Background Daily Reminder coordinator mounted once in RootLayout.
 * - On Native Android/iOS (Capacitor APK): creates the high-importance channel,
 *   requests phone notification permission on first launch when Daily Reminder is ON,
 *   schedules a native OS repeating daily alarm (works even when app is closed or rebooted),
 *   and handles tapping a notification to open the target screen.
 * - On Web/PWA: registers the Service Worker and dispatches scheduled daily notifications
 *   and in-app Neon Postgres alerts once per day.
 */
export function DailyReminderWatcher() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let actionListenerHandle = null;
    let receivedListenerHandle = null;

    const native = isNativeNotificationPlatform();

    if (native) {
      ensureNativeNotificationChannel().catch(() => {});

      LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
        const targetUrl = action?.notification?.extra?.url || "/daily-challenge";
        if (targetUrl && typeof targetUrl === "string") {
          router.push(targetUrl);
        }
      })
        .then((handle) => {
          if (active) {
            actionListenerHandle = handle;
          } else {
            handle.remove().catch(() => {});
          }
        })
        .catch(() => {});

      LocalNotifications.addListener("localNotificationReceived", (notif) => {
        if (notif?.extra?.type === "daily-reminder" && authApi.hasStoredSession()) {
          const todayKey = getLocalDateKey();
          const current = readReminderSettings();
          if (current.lastSentDate !== todayKey) {
            writeReminderSettings({ lastSentDate: todayKey }, { silent: true });
            notificationsApi
              .sendReminder({
                title: notif.title || "Time for your Daily Quizo!",
                body: notif.body || "Take part in a quiz today to maintain your streak!",
                type: "system",
                actionType: "daily",
              })
              .catch(() => {});
          }
        }
      })
        .then((handle) => {
          if (active) {
            receivedListenerHandle = handle;
          } else {
            handle.remove().catch(() => {});
          }
        })
        .catch(() => {});
    } else {
      const settings = readReminderSettings();
      if (settings.enabled) {
        registerReminderServiceWorker();
      }
    }

    const syncNativeSchedule = async () => {
      if (!active || !native) return;
      const current = readReminderSettings();

      if (!current.enabled) {
        await syncNativeDailyReminderSchedule(current);
        return;
      }

      let permission = await checkPhoneNotificationPermission();
      if (permission === "default" && !hasAutoPromptedNotifications()) {
        markAutoPromptedNotifications();
        permission = await requestPhoneNotificationPermission();
      }

      if (permission !== "granted") return;

      let streakDays = 0;
      let daysLeft = 0;
      let liveCount = 0;

      if (authApi.hasStoredSession()) {
        const [profile, sessions] = await Promise.all([
          userApi.getProfile().catch(() => null),
          sessionApi.getActiveSessions().catch(() => []),
        ]);
        streakDays = Number(profile?.stats?.currentStreakDays ?? 0);
        daysLeft = Number(profile?.stats?.daysUntilExpiry ?? 0);
        liveCount = Array.isArray(sessions) ? sessions.length : 0;
      }

      await syncNativeDailyReminderSchedule(current, {
        streakDays,
        daysLeft,
        liveCount,
        promptExactAlarm: false,
      });
    };

    const checkAndFireDailyReminder = async () => {
      if (!active) return;
      const current = readReminderSettings();
      if (!current.enabled) return;

      const todayKey = getLocalDateKey();
      if (current.lastSentDate === todayKey) return;

      const nowHHMM = getLocalHHMM();
      if (nowHHMM < current.time) return;

      if (!authApi.hasStoredSession()) {
        // On web, even if not logged in we wait for session; native OS alarm already handles phone tray.
        return;
      }

      // Mark sent for today immediately to avoid duplicate firing
      writeReminderSettings({ lastSentDate: todayKey }, { silent: true });

      try {
        const [profile, sessions] = await Promise.all([
          userApi.getProfile().catch(() => null),
          sessionApi.getActiveSessions().catch(() => []),
        ]);

        const streakDays = Number(profile?.stats?.currentStreakDays ?? 0);
        const daysLeft = Number(profile?.stats?.daysUntilExpiry ?? 0);
        const liveCount = Array.isArray(sessions) ? sessions.length : 0;
        const copy = buildDailyReminderCopy(current, { streakDays, daysLeft, liveCount });

        // On native Android/iOS, AlarmManager already fires the phone tray notification at the scheduled time.
        // On web/PWA, dispatch the browser/SW notification here.
        if (!native) {
          const perm = await checkPhoneNotificationPermission();
          if (perm === "granted") {
            await showPhoneNotification({
              title: copy.title,
              body: copy.body,
              url: "/daily-challenge",
              tag: `quizo-daily-${todayKey}`,
            });
          }
        }

        await notificationsApi
          .sendReminder({
            title: copy.title,
            body: copy.body,
            streakDays,
            daysLeft,
            type: "system",
            actionType: "daily",
          })
          .catch(() => {});
      } catch {
        // Ignore transient offline errors
      }
    };

    const handleReminderUpdated = () => {
      if (native) {
        syncNativeSchedule().catch(() => {});
      }
      checkAndFireDailyReminder().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (native) {
          syncNativeSchedule().catch(() => {});
        }
        checkAndFireDailyReminder().catch(() => {});
      }
    };

    if (native) {
      syncNativeSchedule().catch(() => {});
    }
    checkAndFireDailyReminder().catch(() => {});

    const interval = setInterval(() => {
      checkAndFireDailyReminder().catch(() => {});
    }, 30_000);

    window.addEventListener("quizo-reminder-updated", handleReminderUpdated);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("quizo-reminder-updated", handleReminderUpdated);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (actionListenerHandle) {
        actionListenerHandle.remove().catch(() => {});
      }
      if (receivedListenerHandle) {
        receivedListenerHandle.remove().catch(() => {});
      }
    };
  }, [router]);

  return null;
}
