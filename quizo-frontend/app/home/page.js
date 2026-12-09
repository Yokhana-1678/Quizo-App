"use client";

import { Suspense, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellRing,
  Bookmark,
  Clock,
  IdCard,
  Loader2,
  PauseCircle,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Swords,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { QuizoBrandIcon } from "@/components/QuizoBrandIcon";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { CodeInput } from "@/components/CodeInput";
import { EmptyState } from "@/components/EmptyState";
import { Modal } from "@/components/Modal";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";
import {
  bookmarkApi,
  dailyChallengeApi,
  notificationsApi,
  sessionApi,
  userApi,
} from "@/lib/api";
import { triggerHaptic } from "@/lib/device";
import {
  clearAllQuizAttempts,
  clearQuizAttempt,
  getAllPausedAttempts,
} from "@/lib/quizAttempt";
import {
  DEFAULT_REMINDER_SETTINGS,
  checkPhoneNotificationPermission,
  formatTime12h,
  getLocalHHMM,
  isNativeNotificationPlatform,
  readReminderSettings,
  requestPhoneNotificationPermission,
  showPhoneNotification,
  syncNativeDailyReminderSchedule,
  writeReminderSettings,
} from "@/lib/dailyReminder";

const PASTEL_CYCLE = ["lavender", "mint", "amber"];

/**
 * T4-01: Home Screen
 * Warm cream canvas, rounded icon top bar, warm peach Start With Quizo hero card,
 * Current Streak card, 6-digit Join form + QR Scan Join modal, stat tiles,
 * Host Studio, Daily Reminder, Play & Compete, and Active Sessions (with Continue & Clear).
 */
function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { profile: firebaseProfile } = useFirebaseAuth();
  const qrScannedCode = (searchParams.get("code") || "").replace(/\D/g, "").slice(0, 6);

  const [loadedUser, setUser] = useState(null);
  const user =
    firebaseProfile?.uid && (!loadedUser || !loadedUser.email)
      ? { ...(loadedUser || {}), ...firebaseProfile }
      : firebaseProfile?.uid && loadedUser && !loadedUser.avatarUrl && firebaseProfile.avatarUrl
        ? {
            ...loadedUser,
            uid: loadedUser.uid || firebaseProfile.uid,
            avatarUrl: firebaseProfile.avatarUrl,
            photoURL: firebaseProfile.photoURL || firebaseProfile.avatarUrl,
          }
        : loadedUser;
  const [sessions, setSessions] = useState([]);
  const [pausedMap, setPausedMap] = useState({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [code, setCode] = useState(qrScannedCode);
  const [playerName, setPlayerName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [codeError, setCodeError] = useState("");
  const [joining, setJoining] = useState(false);

  // QR Scan Auto-Join Modal State
  const [qrModalOpen, setQrModalOpen] = useState(Boolean(qrScannedCode));
  const [qrSession, setQrSession] = useState(null);
  const [qrLoading, setQrLoading] = useState(Boolean(qrScannedCode));
  const [qrError, setQrError] = useState("");

  // Streak & Clear Active Sessions Modals
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearingSessions, setClearingSessions] = useState(false);

  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminder, setReminder] = useState(() => ({ ...DEFAULT_REMINDER_SETTINGS }));
  const [notifPermission, setNotifPermission] = useState("default");
  const [sendingTestNotif, setSendingTestNotif] = useState(false);
  const [dailySummary, setDailySummary] = useState(null);
  const [savedCount, setSavedCount] = useState(0);

  const currentStreakDays = Number(user?.stats?.currentStreakDays ?? 0);
  const longestStreakDays = Number(user?.stats?.longestStreakDays ?? 0);
  const daysUntilExpiry = Number(user?.stats?.daysUntilExpiry ?? 0);
  const streakStatus = user?.stats?.streakStatus || "inactive";
  const lastQuizActivityAt = user?.stats?.lastQuizActivityAt || null;

  useEffect(() => {
    let active = true;
    Promise.all([
      userApi.getProfile().catch(() => null),
      sessionApi.getActiveSessions().catch(() => []),
      notificationsApi.list().catch(() => []),
      dailyChallengeApi.getToday().catch(() => null),
      bookmarkApi.list().catch(() => []),
      checkPhoneNotificationPermission().catch(() => "default"),
    ])
      .then(([profile, activeList, alerts, daily, savedList, perm]) => {
        if (!active) return;
        setUser(profile);
        setPlayerName(profile?.name || "");
        setRollNo(profile?.rollNo || "");
        setSessions(Array.isArray(activeList) ? activeList : []);
        setPausedMap(getAllPausedAttempts());
        setUnreadCount((Array.isArray(alerts) ? alerts : []).filter((n) => n.unread).length);
        setDailySummary(daily);
        setSavedCount(Array.isArray(savedList) ? savedList.length : 0);
        setNotifPermission(perm);
        if (profile?.id && profile?.stats?.dailyReminder) {
          setReminder(writeReminderSettings(profile.stats.dailyReminder));
        } else {
          setReminder(readReminderSettings());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // When a user scans a QR code (?code=XXXXXX), fetch that live session immediately and ask to Join
  useEffect(() => {
    if (!qrScannedCode) return;
    let active = true;
    sessionApi
      .getSessionByCode(qrScannedCode)
      .then((found) => {
        if (!active) return;
        setQrSession(found);
        setQrError("");
        setCode(found.code);
      })
      .catch((err) => {
        if (!active) return;
        setQrSession(null);
        setQrError(err.message || `No live session found for code ${qrScannedCode}.`);
      })
      .finally(() => {
        if (active) setQrLoading(false);
      });
    return () => {
      active = false;
    };
  }, [qrScannedCode]);

  const handleRefresh = async () => {
    triggerHaptic("light");
    setRefreshing(true);
    try {
      const [profile, activeList, alerts] = await Promise.all([
        userApi.getProfile().catch(() => null),
        sessionApi.getActiveSessions().catch(() => []),
        notificationsApi.list().catch(() => []),
      ]);
      if (profile) {
        setUser(profile);
        setPlayerName(profile?.name || "");
        setRollNo(profile?.rollNo || "");
      }
      setSessions(Array.isArray(activeList) ? activeList : []);
      setPausedMap(getAllPausedAttempts());
      setUnreadCount((Array.isArray(alerts) ? alerts : []).filter((n) => n.unread).length);
    } finally {
      setRefreshing(false);
    }
  };

  const hostedSessions = sessions.filter((s) => sessionApi.isCurrentUserHost(s, user));

  const handleClearAllSessions = async () => {
    triggerHaptic("medium");
    setClearingSessions(true);
    try {
      await sessionApi.clearActiveSessions();
      clearAllQuizAttempts();
      const remaining = await sessionApi.getActiveSessions().catch(() => []);
      setSessions(Array.isArray(remaining) ? remaining : []);
      setPausedMap({});
      setClearModalOpen(false);
      toast({
        title: "Active Sessions Cleared",
        description: "Your hosted active sessions and paused attempts have been cleared.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Could not clear sessions",
        description: err.message || "Please try again.",
        variant: "error",
      });
    } finally {
      setClearingSessions(false);
    }
  };

  const handleDeleteOneSession = async (sessionCode) => {
    triggerHaptic("light");
    try {
      await sessionApi.deleteSession(sessionCode);
      clearQuizAttempt(sessionCode);
      setSessions((prev) => prev.filter((s) => s.code !== sessionCode));
      setPausedMap(getAllPausedAttempts());
      toast({ title: `Removed session ${formatCode(sessionCode)}`, variant: "info" });
    } catch (err) {
      toast({
        title: "Could not remove session",
        description: err.message || "Please try again.",
        variant: "error",
      });
    }
  };

  const handleJoin = async (e) => {
    e?.preventDefault();
    setCodeError("");
    if (code.length < 6) {
      setCodeError("Enter all 6 digits of the session code.");
      triggerHaptic("error");
      return false;
    }

    setJoining(true);
    try {
      const session = await sessionApi.joinSession({
        code,
        name: playerName,
        rollNo,
      });
      if (reminder.enabled && reminder.quizAlerts) {
        showPhoneNotification({
          title: `Attending Quiz: ${session.title}`,
          body: `Room ${session.code} joined! Stay active to maintain your 7-day streak.`,
          url: `/lobby?code=${session.code}`,
          tag: `quizo-join-${session.code}`,
        });
      }
      triggerHaptic("success");
      router.push(`/lobby?code=${session.code}`);
      return true;
    } catch (err) {
      triggerHaptic("error");
      setCodeError(err.message);
      toast({ title: "Room Not Found", description: err.message, variant: "error" });
      return false;
    } finally {
      setJoining(false);
    }
  };

  const formatCode = (c) => `${String(c).slice(0, 3)} ${String(c).slice(3, 6)}`;

  const syncReminderToBackend = async (nextSettings) => {
    if (!user?.id) return;
    try {
      const updated = await userApi.updateProfile({
        dailyReminder: {
          enabled: nextSettings.enabled,
          time: nextSettings.time,
          streakAlerts: nextSettings.streakAlerts,
          quizAlerts: nextSettings.quizAlerts,
        },
      });
      setUser(updated);
    } catch {
      // Keep local preference even if guest or offline
    }
  };

  const buildReminderPreview = () => {
    const liveCount = sessions.length;
    const streakLine =
      currentStreakDays > 0
        ? `Current Streak: ${currentStreakDays} ${currentStreakDays === 1 ? "day" : "days"} (${daysUntilExpiry}d left in 7-day window).`
        : "Start your 7-day quiz streak today!";
    const quizLine =
      liveCount > 0
        ? `${liveCount} live ${liveCount === 1 ? "session is" : "sessions are"} ready to attend.`
        : "Join or create a quiz session to keep learning.";

    const parts = [];
    if (reminder.streakAlerts) parts.push(streakLine);
    if (reminder.quizAlerts) parts.push(quizLine);

    return {
      title:
        currentStreakDays > 0
          ? `Quizo Streak Review: ${currentStreakDays} ${currentStreakDays === 1 ? "Day" : "Days"}`
          : "Quizo Daily Reminder",
      body: parts.join(" ") || "Take part in a quiz today to maintain your streak!",
    };
  };

  const handleToggleDailyReminder = async () => {
    triggerHaptic("medium");
    const nextEnabled = !reminder.enabled;

    if (nextEnabled) {
      const permission = await requestPhoneNotificationPermission();
      setNotifPermission(permission);

      const next = writeReminderSettings({ enabled: true, lastSentDate: "" });
      setReminder(next);
      await syncReminderToBackend(next);

      const nativeSchedule = await syncNativeDailyReminderSchedule(next, {
        streakDays: currentStreakDays,
        daysLeft: daysUntilExpiry,
        liveCount: sessions.length,
      });

      const preview = buildReminderPreview();
      const phoneSent =
        permission === "granted"
          ? await showPhoneNotification({
              title: preview.title,
              body: `${preview.body} Daily reminder set for ${formatTime12h(next.time)}.`,
              url: "/daily-challenge",
              tag: "quizo-daily-reminder-on",
            })
          : false;

      const createdAlert = await notificationsApi
        .sendReminder({
          title: `Daily Reminder Active (${formatTime12h(next.time)})`,
          body: preview.body,
          streakDays: currentStreakDays,
          daysLeft: daysUntilExpiry,
          type: "system",
          actionType: "daily",
        })
        .catch(() => null);

      if (createdAlert) {
        setUnreadCount((c) => c + 1);
      }

      toast({
        title: "Daily Reminder ON",
        description: nativeSchedule.scheduled
          ? `Scheduled daily on your phone for ${formatTime12h(next.time)} — fires even when the app is closed.`
          : phoneSent
            ? `Phone notifications enabled for ${formatTime12h(next.time)} (Streak & Quiz alerts).`
            : permission === "denied"
              ? `Saved for ${formatTime12h(next.time)} in Alerts. Enable notifications in phone Settings for Quizo.`
              : `Scheduled for ${formatTime12h(next.time)} — review anytime in Alerts.`,
        variant: "success",
      });
    } else {
      const next = writeReminderSettings({ enabled: false });
      setReminder(next);
      await syncNativeDailyReminderSchedule(next);
      await syncReminderToBackend(next);
      toast({
        title: "Daily Reminder OFF",
        description: "Daily streak & quiz notifications paused.",
        variant: "info",
      });
    }
  };

  const handleUpdateReminderOption = async (patch) => {
    triggerHaptic("light");
    const updatedPatch =
      typeof patch.time === "string" && patch.time > getLocalHHMM()
        ? { ...patch, lastSentDate: "" }
        : patch;
    const next = writeReminderSettings(updatedPatch);
    setReminder(next);
    if (next.enabled) {
      await syncNativeDailyReminderSchedule(next, {
        streakDays: currentStreakDays,
        daysLeft: daysUntilExpiry,
        liveCount: sessions.length,
      });
    }
    await syncReminderToBackend(next);
    if (typeof patch.time === "string" && next.enabled) {
      toast({
        title: "Daily Time Updated",
        description: `Your phone will remind you every day at ${formatTime12h(next.time)}.`,
        variant: "success",
      });
    }
  };

  const handleSendTestReminder = async () => {
    setSendingTestNotif(true);
    triggerHaptic("medium");
    try {
      const permission = await requestPhoneNotificationPermission();
      setNotifPermission(permission);
      const preview = buildReminderPreview();

      const phoneSent =
        permission === "granted"
          ? await showPhoneNotification({
              title: preview.title,
              body: preview.body,
              url: "/notifications",
              tag: `quizo-test-${Date.now()}`,
            })
          : false;

      const createdAlert = await notificationsApi
        .sendReminder({
          title: preview.title,
          body: preview.body,
          streakDays: currentStreakDays,
          daysLeft: daysUntilExpiry,
          type: "system",
          actionType: "daily",
        })
        .catch(() => null);

      if (reminder.enabled && permission === "granted") {
        await syncNativeDailyReminderSchedule(reminder, {
          streakDays: currentStreakDays,
          daysLeft: daysUntilExpiry,
          liveCount: sessions.length,
        });
      }

      if (createdAlert) {
        setUnreadCount((c) => c + 1);
      }

      toast({
        title: phoneSent ? "Notification Sent to Phone!" : "Added to Alerts Tab",
        description: phoneSent
          ? "Check your phone notification tray for your streak & quiz alert."
          : isNativeNotificationPlatform()
            ? "Allow notifications for Quizo in Android Settings to receive daily alerts."
            : "Enable browser notifications on your phone to receive lock-screen banners too.",
        variant: "success",
      });
    } finally {
      setSendingTestNotif(false);
    }
  };

  return (
    <MobileShell showNav unreadCount={unreadCount}>
      {/* Consistent AppHeader — top-left button opens Quizo Dashboard Side Navigation */}
      <AppHeader
        rightSlot={
          <Link
            href="/notifications"
            onClick={() => triggerHaptic("light")}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-border-subtle bg-surface text-ink shadow-card transition active:scale-95"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-home-orange ring-2 ring-surface" />
            )}
          </Link>
        }
      />

      <div className="space-y-5 px-4 pt-3">

        {/* Warm Peach Hero Join Card */}
        <div className="animate-fade-up rounded-3xl border border-border-subtle bg-surface p-3.5 shadow-card">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-home-peach px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar
                name={user?.name || "Quizo"}
                src={user?.avatarUrl || user?.photoURL || ""}
                size="md"
                online={Boolean(user?.name)}
              />
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-ink-secondary">
                  {user?.name ? `Welcome back, ${user.name.split(" ")[0]}` : "Welcome to Quizo"}
                </p>
                <h1 className="truncate text-[17px] font-extrabold tracking-[-0.015em] text-ink">
                  Start With <span className="text-home-orange">Quizo</span>
                </h1>
              </div>
            </div>

            <MiniQuizSparkBadge />
          </div>

          {/* Current Streak Card (matching Images 3 & 4, full Light & Dark mode contrast) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setStreakModalOpen(true);
            }}
            aria-label="Open Current Streak details"
            className="mt-2.5 flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#FDE2C4] bg-linear-to-r from-[#FFF5E6] via-[#FFF9F0] to-[#FFF0DB] px-3.5 py-2.5 text-left shadow-[0_2px_10px_rgba(255,122,0,0.08)] transition hover:brightness-[0.99] active:scale-[0.99] dark:border-[#FF7A00]/30 dark:from-[#261D15] dark:via-[#221A14] dark:to-[#291E14]"
          >
            <div className="flex items-center gap-2.5">
              <StreakFlameIcon active={currentStreakDays > 0} />
              <div className="leading-none">
                <div className="flex items-baseline gap-1.5">
                  <span className="num-tabular text-[24px] font-extrabold tracking-[-0.02em] text-ink">
                    {currentStreakDays}
                  </span>
                  <span className="text-[13px] font-bold text-ink">
                    {currentStreakDays === 1 ? "Day" : "Days"}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-ink-secondary">
                  Current Streak
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="num-tabular rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-bold text-[#C25E00] shadow-xs dark:text-[#FDBA74]">
                {streakStatus === "active"
                  ? `${daysUntilExpiry}d left`
                  : streakStatus === "expiring_soon"
                    ? `${daysUntilExpiry}d left!`
                    : `Best: ${longestStreakDays}d`}
              </span>
            </div>
          </button>

          <form onSubmit={handleJoin} className="mt-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-bold text-ink-secondary">
                Enter 6-digit session code
              </p>
              <span className="rounded-full bg-brand-orange-soft px-2 py-0.5 text-[10px] font-bold text-badge-orange-ink">
                LIVE ROOM
              </span>
            </div>

            <CodeInput
              value={code}
              onChange={(val) => {
                setCode(val);
                if (codeError) setCodeError("");
              }}
              variant="surface"
              error={codeError}
            />

            {/* 2-column User Name & Roll No with labels cleanly above each box */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="home-username"
                  className="mb-1 block pl-1 text-[12px] font-bold text-ink-secondary"
                >
                  User Name
                </label>
                <div className="quizo-input-wrap flex min-h-10.5 items-center gap-2 rounded-full border px-3">
                  <User className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  <input
                    id="home-username"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="User Name"
                    className="quizo-input-field w-full min-w-0 bg-transparent text-[13px] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="home-rollno"
                  className="mb-1 block pl-1 text-[12px] font-bold text-ink-secondary"
                >
                  Roll No
                </label>
                <div className="quizo-input-wrap flex min-h-10.5 items-center gap-2 rounded-full border px-3">
                  <IdCard className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  <input
                    id="home-rollno"
                    type="text"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder="Roll No"
                    className="quizo-input-field num-tabular w-full min-w-0 bg-transparent text-[13px] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={joining}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-home-orange px-5 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(255,122,0,0.32)] transition duration-150 hover:bg-home-orange-hover active:scale-[0.98] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{joining ? "Joining Room..." : "Join Live Session"}</span>
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
          </form>
        </div>

        {/* 2-Column Stat Tiles */}
        <div className="grid grid-cols-2 gap-3">
          <Card
            padding="sm"
            onClick={() => {
              triggerHaptic("light");
              router.push("/history");
            }}
            className="flex items-center gap-3"
          >
            <div className="num-tabular flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tint-blue text-[16px] font-extrabold text-ink">
              {user?.stats?.avgAccuracy ?? 0}%
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-bold leading-tight text-ink">Last Score</p>
              <p className="num-tabular mt-0.5 truncate text-[11px] font-medium text-ink-secondary">
                {user?.stats?.lastScore ?? 0} pts
                {user?.stats?.lastRank ? ` • #${user.stats.lastRank}` : ""}
              </p>
            </div>
          </Card>

          <Card
            padding="sm"
            onClick={() => {
              triggerHaptic("light");
              router.push("/history");
            }}
            className="flex items-center gap-3"
          >
            <div className="num-tabular flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tint-amber text-[18px] font-extrabold text-ink">
              {String(user?.stats?.sessionsJoined ?? 0).padStart(2, "0")}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-bold leading-tight text-ink">Sessions</p>
              <p className="num-tabular mt-0.5 truncate text-[11px] font-medium text-ink-secondary">
                {user?.stats?.sessionsHosted ?? 0} Hosted
              </p>
            </div>
          </Card>
        </div>

        {/* Featured Showcase Card (Sage-Green Host Studio Card) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-extrabold tracking-[-0.015em] text-ink">Host Studio</h2>
            <Link
              href="/create"
              className="text-[12px] font-semibold text-ink-secondary hover:text-home-orange"
            >
              Open Builder
            </Link>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              router.push("/create");
            }}
            className="group relative flex w-full cursor-pointer flex-col overflow-hidden rounded-3xl bg-home-sage p-5 text-left shadow-card transition duration-150 active:scale-[0.985]"
          >
            <div className="flex justify-center py-1">
              <HostStudioIllustration />
            </div>

            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-[18px] font-extrabold leading-tight tracking-[-0.015em] text-ink">
                  Create <span className="text-home-orange">Quizo</span>
                </p>
                <p className="text-[16px] font-bold leading-tight text-ink">
                  <span className="text-home-orange">Sessions</span> In Action
                </p>
              </div>

              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-home-orange text-white shadow-[0_6px_16px_rgba(255,122,0,0.35)] transition duration-150 group-hover:scale-105">
                <ArrowUpRight className="h-5 w-5 stroke-[2.5]" />
              </span>
            </div>
          </button>

          {/* Daily Reminder Banner */}
          <div className="flex items-center gap-3 rounded-2xl border border-[#FDE2C4] bg-linear-to-r from-[#FFF5E6] via-[#FFF9F0] to-[#FFF1DD] px-3.5 py-3 shadow-[0_2px_10px_rgba(255,122,0,0.08)] dark:border-[#FF7A00]/30 dark:from-[#261D15] dark:via-[#221A14] dark:to-[#291E14]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                checkPhoneNotificationPermission()
                  .then((perm) => setNotifPermission(perm))
                  .catch(() => {});
                setReminderModalOpen(true);
              }}
              aria-label="Configure Daily Reminder time and notification alerts"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
            >
              <DailyReminderBellIcon active={reminder.enabled} />

              <span aria-hidden="true" className="h-9 w-px shrink-0 bg-[#E8D5BC] dark:bg-white/15" />

              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-extrabold leading-tight text-ink">
                  Daily Reminder
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-snug text-ink-secondary">
                  {reminder.enabled
                    ? `Active at ${formatTime12h(reminder.time)} • Streak & Quiz alerts`
                    : "Get reminded to take a quiz every day!"}
                </p>
              </div>
            </button>

            {/* ON / OFF Orange Pill Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={reminder.enabled}
              aria-label={reminder.enabled ? "Turn off Daily Reminder" : "Turn on Daily Reminder"}
              onClick={handleToggleDailyReminder}
              className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ${
                reminder.enabled
                  ? "bg-[#FF7A00] shadow-[0_3px_10px_rgba(255,122,0,0.32)]"
                  : "bg-[#CBD5E1] dark:bg-[#334155]"
              }`}
            >
              <span
                className={`pointer-events-none select-none text-[10.5px] font-extrabold tracking-wide transition-all duration-200 ${
                  reminder.enabled
                    ? "ml-2 text-white"
                    : "ml-auto mr-2 text-[#475569] dark:text-[#E2E8F0]"
                }`}
              >
                {reminder.enabled ? "ON" : "OFF"}
              </span>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  reminder.enabled ? "left-1 translate-x-8" : "left-1 translate-x-0"
                }`}
              />
            </button>
          </div>
        </section>

        {/* Challenge, Battle & Saved Questions Arena */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-extrabold tracking-[-0.015em] text-ink">
              Play &amp; Compete
            </h2>
            <Link
              href="/explore"
              className="text-[12px] font-semibold text-ink-secondary hover:text-home-orange"
            >
              Explore All
            </Link>
          </div>

          {/* Daily Challenge Compact Spotlight */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              router.push("/daily-challenge");
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-3xl bg-linear-to-r from-[#0A1D4D] via-[#122D6E] to-[#1E3A8A] px-4 py-3.5 text-left text-white shadow-[0_8px_22px_rgba(10,29,77,0.18)] transition active:scale-[0.985]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF7A00] px-2.5 py-0.5 text-[10.5px] font-extrabold">
                  <Sparkles className="h-3 w-3" />
                  Daily Challenge
                </span>
                <span className="num-tabular text-[11px] font-bold text-[#FFD166]">
                  {dailySummary?.completedToday
                    ? "Completed ✓"
                    : `+${dailySummary?.bonusPoints || 150} Bonus`}
                </span>
              </div>
              <p className="mt-1.5 truncate text-[15px] font-extrabold">
                {dailySummary?.title || "Today's Challenge Ready"}
              </p>
              <p className="text-[11.5px] text-white/75">
                Daily streaks • Bonus points • Completion badges
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0A1D4D]">
              <ArrowUpRight className="h-5 w-5 stroke-[2.3]" />
            </span>
          </button>

          {/* 2-Column Quick Access: Real-Time Quiz Battle & Saved Questions */}
          <div className="grid grid-cols-2 gap-3">
            <Card
              tint="amber"
              padding="md"
              onClick={() => {
                triggerHaptic("medium");
                router.push("/battle");
              }}
              className="space-y-2"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF7A00] text-white shadow-xs">
                <Swords className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[14px] font-extrabold leading-tight text-ink">
                  Quiz Battle
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                  Challenge friends live
                </p>
              </div>
            </Card>

            <Card
              tint="blue"
              padding="md"
              onClick={() => {
                triggerHaptic("light");
                router.push("/saved");
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0A1D4D] text-white shadow-xs dark:bg-[#2563EB]">
                  <Bookmark className="h-5 w-5" />
                </span>
                <span className="num-tabular rounded-full bg-surface px-2 py-0.5 text-[11px] font-extrabold text-[#1E3A8A] dark:text-[#93C5FD]">
                  {savedCount}
                </span>
              </div>
              <div>
                <p className="text-[14px] font-extrabold leading-tight text-ink">
                  Saved Questions
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                  Revisit tricky Qs
                </p>
              </div>
            </Card>
          </div>
        </section>

        {/* Active Sessions (with Paused Continue + Clear All / Remove Single) */}
        <section className="space-y-3 pb-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-extrabold tracking-[-0.015em] text-ink">
              Active Sessions
            </h2>

            <div className="flex items-center gap-1">
              {hostedSessions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setClearModalOpen(true);
                  }}
                  aria-label="Clear your hosted active sessions"
                  className="flex h-9 cursor-pointer items-center gap-1 rounded-full bg-state-error-bg px-3 text-[12px] font-bold text-state-error transition hover:opacity-85 active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="Refresh active sessions"
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-ink-secondary transition hover:bg-subtle"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <SkeletonSessionCard />
              <SkeletonSessionCard />
            </div>
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No Active Sessions Yet"
              description="Create a quiz or poll in Host Studio, or enter a 6-digit session code above to join."
              actionLabel="Create a Session"
              onAction={() => router.push("/create")}
            />
          ) : (
            <div className="space-y-3">
              {sessions.map((session, idx) => {
                const tint = PASTEL_CYCLE[idx % PASTEL_CYCLE.length];
                const pausedAttempt = session.type === "quiz" ? pausedMap[session.code] : null;
                const resumeQNum = pausedAttempt ? (pausedAttempt.currentQuestionIndex || 0) + 1 : 1;
                const totalQs = session.questions?.length || pausedAttempt?.totalQuestions || 0;

                return (
                  <Card
                    key={session.code}
                    tint={tint}
                    padding="md"
                    className={`space-y-2.5 ${
                      qrScannedCode && qrScannedCode === session.code
                        ? "ring-2 ring-[#FF7A00]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="num-tabular inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-[11px] font-bold text-ink shadow-xs">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              session.type === "poll" ? "bg-home-orange" : "bg-[#22C55E]"
                            }`}
                          />
                          {session.type === "poll" ? "Live Poll" : "Live Quiz"} •{" "}
                          {formatCode(session.code)}
                        </span>

                        {pausedAttempt && (
                          <span className="num-tabular inline-flex items-center gap-1 rounded-full bg-[#FF7A00] px-2.5 py-1 text-[10.5px] font-extrabold text-white shadow-xs">
                            <PauseCircle className="h-3 w-3" />
                            Paused • Q{resumeQNum}/{totalQs || 1}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="num-tabular inline-flex items-center gap-1 text-[12px] font-bold text-ink">
                          <Users className="h-3.5 w-3.5 text-home-orange" />
                          {session.participantCount}
                        </span>
                        {sessionApi.isCurrentUserHost(session, user) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("light");
                                router.push(`/create?edit=${session.code}`);
                              }}
                              aria-label={`Edit ${session.title}`}
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface/95 px-2.5 text-[11px] font-bold text-[#1E3A8A] shadow-xs transition hover:bg-surface active:scale-95 dark:text-[#93C5FD]"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOneSession(session.code)}
                              aria-label={`Remove ${session.title}`}
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-surface/80 text-ink-muted transition hover:bg-state-error-bg hover:text-state-error active:scale-95"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        if (pausedAttempt) {
                          router.push(`/quiz?code=${session.code}&q=${resumeQNum}`);
                        } else {
                          router.push(`/lobby?code=${session.code}`);
                        }
                      }}
                      className="block w-full cursor-pointer text-left"
                    >
                      <h3 className="text-[15px] font-extrabold leading-snug text-ink">
                        {session.title}
                      </h3>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="num-tabular text-[12px] font-medium text-ink-secondary">
                          {pausedAttempt
                            ? `${pausedAttempt.remainingSeconds || 0}s left • ${pausedAttempt.score || 0} pts saved`
                            : session.type === "poll"
                              ? `${session.questions?.length || 1} poll prompts • Live voting`
                              : `${session.questions?.length || 0} questions • Host: ${session.hostName}`}
                        </p>

                        {pausedAttempt ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-home-orange px-3 py-1.5 text-[12px] font-extrabold text-white shadow-xs">
                            <Play className="h-3 w-3 fill-white" />
                            Continue
                          </span>
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-xs">
                            <ArrowUpRight className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </button>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* QR Scan Join Live Session Modal (auto-opens when scanning QR with Google Lens / Camera) */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="Join Live Session"
      >
        <div className="space-y-4">
          {qrLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#FF7A00]" />
              <p className="text-[14px] font-bold text-ink">
                Loading Session {formatCode(qrScannedCode)}...
              </p>
              <p className="text-[12px] text-ink-secondary">
                Connecting to the live Quizo room
              </p>
            </div>
          ) : qrSession ? (
            <form
              onSubmit={async (e) => {
                const ok = await handleJoin(e);
                if (ok) setQrModalOpen(false);
              }}
              className="space-y-3.5"
            >
              <div className="rounded-2xl bg-linear-to-br from-[#0A1D4D] via-[#122D6E] to-[#1E3A8A] p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF7A00] px-2.5 py-0.5 text-[11px] font-extrabold">
                    <QrCode className="h-3.5 w-3.5" />
                    {qrSession.type === "poll" ? "Live Poll" : "Live Quiz"}
                  </span>
                  <span className="num-tabular rounded-full bg-white/15 px-2.5 py-0.5 text-[11.5px] font-bold">
                    Code {formatCode(qrSession.code)}
                  </span>
                </div>
                <h3 className="mt-2.5 text-[17px] font-extrabold leading-snug">
                  {qrSession.title}
                </h3>
                <p className="mt-1 text-[12px] text-white/80">
                  Hosted by <strong className="text-white">{qrSession.hostName}</strong> •{" "}
                  {qrSession.questions?.length || 0}{" "}
                  {qrSession.questions?.length === 1 ? "question" : "questions"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="qr-username"
                    className="mb-1 block pl-1 text-[12px] font-bold text-ink-secondary"
                  >
                    Your Name
                  </label>
                  <div className="quizo-input-wrap flex min-h-10.5 items-center gap-2 rounded-full border px-3">
                    <User className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <input
                      id="qr-username"
                      type="text"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Enter Name"
                      className="quizo-input-field w-full min-w-0 bg-transparent text-[13px] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="qr-rollno"
                    className="mb-1 block pl-1 text-[12px] font-bold text-ink-secondary"
                  >
                    Roll No
                  </label>
                  <div className="quizo-input-wrap flex min-h-10.5 items-center gap-2 rounded-full border px-3">
                    <IdCard className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <input
                      id="qr-rollno"
                      type="text"
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value)}
                      placeholder="Optional"
                      className="quizo-input-field num-tabular w-full min-w-0 bg-transparent text-[13px] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={joining}
                className="flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full bg-home-orange px-5 text-[15px] font-extrabold text-white shadow-[0_8px_20px_rgba(255,122,0,0.35)] transition hover:bg-home-orange-hover active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{joining ? "Joining Session..." : "Join Live Session"}</span>
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-center">
              <p className="text-[14px] font-bold text-ink">Session Room Not Found</p>
              <p className="text-[12.5px] text-ink-secondary">
                {qrError || `Could not find an active session for code ${formatCode(qrScannedCode)}.`}
              </p>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full bg-home-orange px-5 text-[14px] font-bold text-white"
              >
                Enter Code Manually on Home
              </button>
            </div>
          )}
        </div>
      </Modal>

      {/* Current Streak Detail Modal (Light & Dark Mode Safe) */}
      <Modal
        open={streakModalOpen}
        onClose={() => setStreakModalOpen(false)}
        title="Current Streak"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#FDE2C4] bg-linear-to-r from-[#FFF5E6] to-[#FFF0DB] p-4 dark:border-[#FF7A00]/30 dark:from-[#261D15] dark:to-[#291E14]">
            <div className="flex items-center gap-3">
              <StreakFlameIcon active={currentStreakDays > 0} size="lg" />
              <div>
                <p className="num-tabular text-[26px] font-extrabold leading-none text-ink">
                  {currentStreakDays} {currentStreakDays === 1 ? "Day" : "Days"}
                </p>
                <p className="mt-1 text-[12px] font-semibold text-ink-secondary">Current Streak</p>
              </div>
            </div>
            <div className="rounded-xl bg-surface/90 px-3 py-2 text-right shadow-xs">
              <p className="num-tabular text-[16px] font-extrabold text-[#F56E00] dark:text-[#FDBA74]">
                {longestStreakDays}
              </p>
              <p className="text-[10.5px] font-semibold text-ink-secondary">Best Streak</p>
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-subtle/60 p-3.5 text-[13px] leading-relaxed text-ink-secondary">
            <p className="font-bold text-ink">Keep Your Streak Alive</p>
            <p className="mt-1">
              Join or complete a quiz, Daily Challenge, or live poll at least once every{" "}
              <strong>7 days</strong> to keep growing your streak!
            </p>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-surface px-3.5 py-3 text-[12.5px]">
            <span className="font-semibold text-ink-secondary">7-Day Window Status</span>
            <span
              className={`num-tabular rounded-full px-2.5 py-1 text-[11.5px] font-bold ${
                streakStatus === "active"
                  ? "bg-state-success-bg text-state-success"
                  : streakStatus === "expiring_soon"
                    ? "bg-brand-orange-soft text-badge-orange-ink"
                    : "bg-state-info-bg text-state-info"
              }`}
            >
              {streakStatus === "active"
                ? `${daysUntilExpiry}d left to maintain`
                : streakStatus === "expiring_soon"
                  ? `Play soon · ${daysUntilExpiry}d left`
                  : "Play a quiz to start!"}
            </span>
          </div>

          {lastQuizActivityAt && (
            <p className="text-center text-[11.5px] font-medium text-ink-muted">
              Last quiz activity:{" "}
              {new Date(lastQuizActivityAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setStreakModalOpen(false);
              router.push("/daily-challenge");
            }}
            className="flex min-h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-home-orange px-5 text-[14px] font-bold text-white shadow-[0_6px_16px_rgba(255,122,0,0.3)] transition hover:bg-home-orange-hover active:scale-[0.985]"
          >
            <span>Play Daily Challenge</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </Modal>

      {/* Confirm Clear All Active Sessions Modal */}
      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Clear Active Sessions?"
      >
        <div className="space-y-4">
          <p className="text-[13.5px] leading-relaxed text-ink-secondary">
            This will clear your <strong>{hostedSessions.length}</strong> hosted active{" "}
            {hostedSessions.length === 1 ? "session" : "sessions"} and any paused quiz progress from Home.
            Your completed quiz <strong>History</strong> and <strong>Rankings</strong> will remain
            safe.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setClearModalOpen(false)}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface px-4 text-[13.5px] font-bold text-ink transition hover:bg-subtle"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={clearingSessions}
              onClick={handleClearAllSessions}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[#DC2626] px-4 text-[13.5px] font-bold text-white transition hover:brightness-95 enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {clearingSessions ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>{clearingSessions ? "Clearing..." : "Clear All"}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Daily Reminder Phone Notification Settings Modal */}
      <Modal
        open={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
        title="Daily Reminder Settings"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#FDE2C4] bg-linear-to-r from-[#FFF5E6] to-[#FFF0DB] p-3.5 dark:border-[#FF7A00]/30 dark:from-[#261D15] dark:to-[#291E14]">
            <div className="flex items-center gap-2.5">
              <DailyReminderBellIcon active={reminder.enabled} />
              <div>
                <p className="text-[14px] font-extrabold text-ink">
                  Daily Phone Notifications
                </p>
                <p className="text-[11.5px] font-medium text-ink-secondary">
                  {reminder.enabled
                    ? `Enabled • Every day at ${formatTime12h(reminder.time)}`
                    : "Turn ON to get daily streak & quiz alerts"}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={reminder.enabled}
              aria-label={
                reminder.enabled
                  ? "Turn off Daily Phone Notifications"
                  : "Turn on Daily Phone Notifications"
              }
              onClick={handleToggleDailyReminder}
              className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ${
                reminder.enabled ? "bg-[#FF7A00]" : "bg-[#CBD5E1] dark:bg-[#334155]"
              }`}
            >
              <span
                className={`pointer-events-none select-none text-[10.5px] font-extrabold ${
                  reminder.enabled
                    ? "ml-2 text-white"
                    : "ml-auto mr-2 text-[#475569] dark:text-[#E2E8F0]"
                }`}
              >
                {reminder.enabled ? "ON" : "OFF"}
              </span>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  reminder.enabled ? "left-1 translate-x-8" : "left-1 translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Reminder Time Picker */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4.5 w-4.5 text-[#FF7A00]" />
              <div>
                <label htmlFor="daily-reminder-time" className="block text-[13px] font-bold text-ink">
                  Reminder Time
                </label>
                <p className="text-[11px] text-ink-secondary">When to alert your phone daily</p>
              </div>
            </div>
            <input
              id="daily-reminder-time"
              type="time"
              value={reminder.time}
              onChange={(e) => handleUpdateReminderOption({ time: e.target.value })}
              className="num-tabular rounded-xl border border-border-subtle bg-subtle px-2.5 py-1.5 text-[13px] font-bold text-ink focus:border-[#FF7A00] focus:outline-none"
            />
          </div>

          {/* Alert Categories: Daily Streak Review + Quiz Attendance */}
          <div className="space-y-2 rounded-2xl border border-border-subtle bg-surface p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
              <span className="min-w-0 block">
                <span className="block text-[13px] font-bold text-ink">Daily Streak Review</span>
                <span className="block text-[11.5px] text-ink-secondary">
                  Review your current streak ({currentStreakDays}{" "}
                  {currentStreakDays === 1 ? "day" : "days"}) &amp; 7-day countdown
                </span>
              </span>
              <input
                type="checkbox"
                checked={reminder.streakAlerts}
                onChange={(e) => handleUpdateReminderOption({ streakAlerts: e.target.checked })}
                className="h-5 w-5 accent-[#FF7A00]"
              />
            </label>

            <div className="h-px bg-border-subtle" />

            <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
              <span className="min-w-0 block">
                <span className="block text-[13px] font-bold text-ink">Quiz Attendance Alerts</span>
                <span className="block text-[11.5px] text-ink-secondary">
                  Notify when attending live quizzes &amp; when sessions are open
                </span>
              </span>
              <input
                type="checkbox"
                checked={reminder.quizAlerts}
                onChange={(e) => handleUpdateReminderOption({ quizAlerts: e.target.checked })}
                className="h-5 w-5 accent-[#FF7A00]"
              />
            </label>
          </div>

          {/* Phone Notification Permission Status */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-subtle/60 px-3.5 py-2.5 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary">
              <Smartphone className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              Phone Permission
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                notifPermission === "granted"
                  ? "bg-state-success-bg text-state-success"
                  : notifPermission === "denied"
                    ? "bg-state-error-bg text-state-error"
                    : "bg-state-info-bg text-state-info"
              }`}
            >
              {notifPermission === "granted"
                ? isNativeNotificationPlatform()
                  ? "Allowed on Phone"
                  : "Allowed on Device"
                : notifPermission === "denied"
                  ? isNativeNotificationPlatform()
                    ? "Blocked in Phone Settings"
                    : "Blocked in Browser"
                  : notifPermission === "unsupported"
                    ? "In-App Alerts Only"
                    : "Tap ON to Allow"}
            </span>
          </div>

          {/* Send Test Notification + Review Alerts Buttons */}
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={sendingTestNotif}
              onClick={handleSendTestReminder}
              className="flex min-h-11.5 w-full items-center justify-center gap-2 rounded-full bg-home-orange px-5 text-[14px] font-bold text-white shadow-[0_6px_16px_rgba(255,122,0,0.3)] transition hover:bg-home-orange-hover active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{sendingTestNotif ? "Sending..." : "Send Test Phone Notification"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setReminderModalOpen(false);
                router.push("/notifications");
              }}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border-subtle bg-surface px-5 text-[13.5px] font-bold text-ink transition hover:bg-subtle active:scale-[0.985]"
            >
              <BellRing className="h-4 w-4 text-[#FF7A00]" />
              <span>Review Streak & Quiz Alerts</span>
            </button>
          </div>
        </div>
      </Modal>
    </MobileShell>
  );
}

/** Warm cream/orange outlined bell icon matching the Daily Reminder mockup */
function DailyReminderBellIcon({ active = false }) {
  return (
    <svg viewBox="0 0 40 40" className="h-9.5 w-9.5 shrink-0" fill="none" aria-hidden="true">
      {/* Bell top ring */}
      <circle cx="20" cy="8.5" r="2.6" stroke="#3D2614" strokeWidth="2.1" fill="#FDE6C9" />
      {/* Bell dome */}
      <path
        d="M20 11C14.8 11 11.4 14.8 11.4 20.1V24.2C11.4 25.5 10.6 26.8 9.4 27.6C8.8 28 9.1 29 9.8 29H30.2C30.9 29 31.2 28 30.6 27.6C29.4 26.8 28.6 25.5 28.6 24.2V20.1C28.6 14.8 25.2 11 20 11Z"
        fill={active ? "#FFCB8B" : "#FCE2BF"}
        stroke="#3D2614"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Subtle warm highlight inside bell */}
      <path
        d="M15.2 18.5C15.5 16 17.1 14.3 19.2 14"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Bell clapper */}
      <path
        d="M16.8 29.2C17.2 31.1 18.5 32.3 20 32.3C21.5 32.3 22.8 31.1 23.2 29.2"
        stroke="#3D2614"
        strokeWidth="2.1"
        strokeLinecap="round"
        fill="#FDBA74"
      />
      {active && <circle cx="29.5" cy="11.5" r="3.4" fill="#FF7A00" stroke="#FFF7EC" strokeWidth="1.5" />}
    </svg>
  );
}

/** Compact playful orange '?' spark badge for the warm peach welcome banner */
function StreakFlameIcon({ active = false, size = "md" }) {
  const uid = useId();
  const outerId = `${uid}-outer`;
  const innerId = `${uid}-inner`;
  const dims = size === "lg" ? "h-11 w-11" : "h-9.5 w-9.5";
  return (
    <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={outerId} x1="22" y1="6" x2="22" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? "#FFB020" : "#FFC56E"} />
          <stop offset="55%" stopColor={active ? "#FF6B00" : "#FF9B3D"} />
          <stop offset="100%" stopColor={active ? "#E84A0C" : "#E57A25"} />
        </linearGradient>
        <linearGradient id={innerId} x1="22" y1="18" x2="22" y2="37" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0A8" />
          <stop offset="100%" stopColor="#FF9E1B" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="24" r="15" fill="#FF9E1B" opacity={active ? "0.18" : "0.1"} />
      <path
        d="M23.2 7.2C23.5 12.2 18.6 15.1 17.7 19.6C16.2 18.1 15.8 15.8 16.4 13.7C12.3 16.6 10.6 21.8 11.4 26.8C12.3 33.1 16.9 37.5 22.6 37.5C29.1 37.5 33.4 32.3 33.4 25.9C33.4 18.5 27.6 12.6 23.2 7.2Z"
        fill={`url(#${outerId})`}
      />
      <path
        d="M22.4 20.8C22.4 24 19.2 25.5 18.7 28.4C18.2 31.8 20.1 34.4 22.7 34.4C25.9 34.4 27.9 31.7 27.9 28.4C27.9 25.2 25 22.8 22.4 20.8Z"
        fill={`url(#${innerId})`}
      />
      <path d="M8.5 16L9.4 18.1L11.5 19L9.4 19.9L8.5 22L7.6 19.9L5.5 19L7.6 18.1L8.5 16Z" fill="#FFB020" />
      <circle cx="34.5" cy="13.5" r="1.6" fill="#FF981A" />
      <circle cx="11.5" cy="11.5" r="1.2" fill="#FFB84D" />
    </svg>
  );
}

function MiniQuizSparkBadge() {
  return (
    <QuizoBrandIcon
      size={46}
      className="rounded-2xl shadow-[0_6px_14px_rgba(11,30,78,0.22)]"
    />
  );
}

/** Custom 3D-feel stacked books, graduation cap & quiz card illustration */
function HostStudioIllustration() {
  return (
    <svg viewBox="0 0 240 132" className="h-32 w-auto max-w-full" fill="none" aria-hidden="true">
      {/* Floor shadow */}
      <ellipse cx="120" cy="120" rx="76" ry="9" fill="#9BB57A" opacity="0.35" />

      {/* Bottom warm yellow book */}
      <g transform="rotate(-4 120 100)">
        <rect x="52" y="88" width="136" height="24" rx="7" fill="#FBBF24" />
        <rect x="60" y="93" width="120" height="14" rx="4" fill="#FEF3C7" />
        <path d="M 112 104 L 118 122 L 126 116 L 134 122 L 132 104 Z" fill="#EF4444" />
      </g>

      {/* Middle sky-blue book */}
      <g transform="rotate(3 120 76)">
        <rect x="56" y="64" width="128" height="24" rx="7" fill="#38BDF8" />
        <rect x="64" y="69" width="112" height="14" rx="4" fill="#E0F2FE" />
      </g>

      {/* Rolled Diploma Scroll */}
      <g transform="rotate(-5 148 56)">
        <rect
          x="108"
          y="46"
          width="72"
          height="18"
          rx="9"
          fill="#FFF7ED"
          stroke="#FED7AA"
          strokeWidth="2"
        />
        <rect x="139" y="45" width="10" height="20" rx="3" fill="#FF7A00" />
      </g>

      {/* Graduation Cap */}
      <g transform="translate(56, 12)">
        <polygon points="56,8 106,24 56,40 6,24" fill="#1F2937" />
        <path d="M 28 31 V 46 C 28 53 84 53 84 46 V 31" fill="#374151" />
        <line
          x1="94"
          y1="28"
          x2="94"
          y2="50"
          stroke="#FBBF24"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="94" cy="52" r="4" fill="#FF7A00" />
      </g>

      {/* Floating Sparkle Stars */}
      <circle cx="196" cy="36" r="5" fill="#FF7A00" />
      <circle cx="44" cy="52" r="4" fill="#38BDF8" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <MobileShell showNav>
          <div className="space-y-3 px-4 pb-4 safe-top">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        </MobileShell>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
