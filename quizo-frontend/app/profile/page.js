"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  ChevronRight,
  Edit3,
  IdCard,
  KeyRound,
  LogOut,
  Moon,
  Sun,
  User,
  Vibrate,
  Volume2,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Modal } from "@/components/Modal";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { useTheme } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";
import { authApi, notificationsApi, userApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";
import {
  formatTime12h,
  requestPhoneNotificationPermission,
  syncNativeDailyReminderSchedule,
  writeReminderSettings,
} from "@/lib/dailyReminder";

/**
 * C-07: Profile & Settings Screen
 * Inspired by Reference Image 4 (3rd screen): Identity card, 3 pastel stat tiles,
 * Edit Profile, Change Password, Light/Dark theme, Sound & Vibration toggles, and Logout.
 */
function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { profile: firebaseProfile } = useFirebaseAuth();
  const settingsRef = useRef(null);
  const {
    theme,
    setTheme,
    soundEnabled,
    setSoundEnabled,
    hapticsEnabled,
    setHapticsEnabled,
    pushEnabled,
    setPushEnabled,
  } = useTheme();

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
  const [unreadCount, setUnreadCount] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editRoll, setEditRoll] = useState("");
  const [editDept, setEditDept] = useState("");

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [nextPwd, setNextPwd] = useState("");
  const [pwdError, setPwdError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      userApi.getProfile().catch(() => null),
      notificationsApi.list().catch(() => []),
    ]).then(([profile, alerts]) => {
      if (!active) return;
      if (profile) {
        setUser(profile);
        setEditName(profile.name || "");
        setEditRoll(profile.rollNo || "");
        setEditDept(profile.department || "");
      }
      setUnreadCount((Array.isArray(alerts) ? alerts : []).filter((a) => a.unread).length);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (searchParams.get("section") === "settings" && settingsRef.current) {
      settingsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [searchParams]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editName.trim()) {
      toast({ title: "Name cannot be empty", variant: "error" });
      return;
    }
    try {
      const updated = await userApi.updateProfile({
        name: editName.trim(),
        rollNo: editRoll.trim(),
        department: editDept.trim(),
      });
      setUser(updated);
      setEditOpen(false);
      triggerHaptic("success");
      toast({ title: "Profile updated", variant: "success" });
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could not update profile",
        description: err.message || "Please try again.",
        variant: "error",
      });
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    setPwdError("");
    if (!currentPwd || nextPwd.length < 6) {
      setPwdError("Enter current password and a new password of at least 6 characters.");
      return;
    }
    try {
      await authApi.resetPassword(nextPwd, "", "", currentPwd);
      setPasswordOpen(false);
      setCurrentPwd("");
      setNextPwd("");
      triggerHaptic("success");
      toast({ title: "Password changed successfully", variant: "success" });
    } catch (err) {
      triggerHaptic("error");
      setPwdError(err.message || "Could not update password.");
    }
  };

  const handleLogout = async () => {
    triggerHaptic("medium");
    try {
      await authApi.logout();
    } finally {
      toast({ title: "Signed out", variant: "info" });
      router.replace("/auth?tab=login");
    }
  };

  return (
    <MobileShell showNav unreadCount={unreadCount}>
      <AppHeader />
      <div className="space-y-4 px-4 pt-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">Profile & Settings</h1>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            aria-label="Edit profile"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border-subtle bg-surface text-ink shadow-card active:scale-95"
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>

        {/* Identity Card + Pastel Stat Tiles */}
        <Card padding="lg">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar
                name={user?.name || "User"}
                src={user?.avatarUrl || user?.photoURL || ""}
                size="lg"
                online={Boolean(user?.id)}
              />
              <div className="min-w-0">
                <h2 className="truncate text-[17px] font-bold text-ink">
                  {user?.name || "Guest User"}
                </h2>
                <p className="truncate text-[12px] text-ink-secondary">
                  {user?.email || "Sign in to manage your account"}
                </p>
                {(user?.department || user?.rollNo) && (
                  <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                    {[user?.department, user?.rollNo ? `ID ${user.rollNo}` : ""]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
            <Card tint="lavender" padding="sm">
              <p className="num-tabular text-[20px] font-extrabold text-ink">
                {String(user?.stats?.sessionsJoined ?? 0).padStart(2, "0")}
              </p>
              <p className="text-[11px] font-semibold text-ink-secondary">Joined</p>
            </Card>
            <Card tint="mint" padding="sm">
              <p className="num-tabular text-[20px] font-extrabold text-ink">
                {String(user?.stats?.sessionsHosted ?? 0).padStart(2, "0")}
              </p>
              <p className="text-[11px] font-semibold text-ink-secondary">Hosted</p>
            </Card>
            <Card tint="blue" padding="sm">
              <p className="num-tabular text-[20px] font-extrabold text-ink">
                {user?.stats?.avgAccuracy ?? 0}%
              </p>
              <p className="text-[11px] font-semibold text-ink-secondary">Accuracy</p>
            </Card>
          </div>
        </Card>

        {/* Preferences Card */}
        <div ref={settingsRef}>
        <Card padding="md" className="divide-y divide-border-subtle">
          <ToggleSwitch
            icon={theme === "dark" ? Moon : Sun}
            label="Dark Mode"
            description="Switch light and dark appearance"
            checked={theme === "dark"}
            onChange={(val) => setTheme(val ? "dark" : "light")}
          />
          <ToggleSwitch
            icon={Volume2}
            label="Sound Effects"
            description="Answer feedback & timer chimes"
            checked={soundEnabled}
            onChange={setSoundEnabled}
          />
          <ToggleSwitch
            icon={Vibrate}
            label="Vibration & Haptics"
            description="Tactile response on option tap"
            checked={hapticsEnabled}
            onChange={setHapticsEnabled}
          />
          <ToggleSwitch
            icon={Bell}
            label="Session & Daily Alerts"
            description="Notify daily and when rooms go live"
            checked={pushEnabled}
            onChange={async (val) => {
              setPushEnabled(val);
              if (val) {
                const perm = await requestPhoneNotificationPermission();
                const nextRem = writeReminderSettings({ enabled: true });
                await syncNativeDailyReminderSchedule(nextRem);
                toast({
                  title: perm === "granted" ? "Phone Notifications ON" : "Alerts Enabled",
                  description:
                    perm === "granted"
                      ? `Daily reminder scheduled on your phone for ${formatTime12h(nextRem.time)}.`
                      : "Allow notifications in phone Settings for Quizo to get daily alerts.",
                  variant: perm === "granted" ? "success" : "info",
                });
              } else {
                const nextRem = writeReminderSettings({ enabled: false });
                await syncNativeDailyReminderSchedule(nextRem);
                toast({ title: "Daily & Session Alerts Paused", variant: "info" });
              }
            }}
          />
        </Card>
        </div>

        {/* Account Actions */}
        <Card padding="sm" className="divide-y divide-border-subtle">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex min-h-13 w-full items-center justify-between gap-3 px-2 text-left transition active:opacity-75"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-subtle">
                <User className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[14px] font-semibold">Edit Profile</p>
                <p className="text-[12px] text-ink-secondary">
                  Update name, roll number & team
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-ink-muted" />
          </button>

          <button
            type="button"
            onClick={() => setPasswordOpen(true)}
            className="flex min-h-13 w-full items-center justify-between gap-3 px-2 text-left transition active:opacity-75"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-subtle">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[14px] font-semibold">Change Password</p>
                <p className="text-[12px] text-ink-secondary">
                  Update account security credentials
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-ink-muted" />
          </button>
        </Card>

        {/* Logout */}
        <div className="pb-2">
          <Button
            variant="danger"
            fullWidth
            iconLeft={<LogOut className="h-4 w-4" />}
            onClick={handleLogout}
          >
            Sign Out
          </Button>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile">
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <Input
            id="edit-name"
            icon={User}
            label="Full Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />
          <Input
            id="edit-roll"
            icon={IdCard}
            label="Roll No / Employee ID"
            value={editRoll}
            onChange={(e) => setEditRoll(e.target.value)}
          />
          <Input
            id="edit-dept"
            icon={Edit3}
            label="Team / Department"
            value={editDept}
            onChange={(e) => setEditDept(e.target.value)}
          />
          <Button type="submit" variant="plum" fullWidth>
            Save Changes
          </Button>
        </form>
      </Modal>

      {/* Change Password Modal */}
      <Modal open={passwordOpen} onClose={() => setPasswordOpen(false)} title="Change Password">
        <form onSubmit={handleSavePassword} className="space-y-3.5">
          <Input
            id="pwd-current"
            icon={KeyRound}
            type="password"
            label="Current Password"
            value={currentPwd}
            onChange={(e) => {
              setCurrentPwd(e.target.value);
              setPwdError("");
            }}
          />
          <Input
            id="pwd-next"
            icon={KeyRound}
            type="password"
            label="New Password"
            value={nextPwd}
            onChange={(e) => {
              setNextPwd(e.target.value);
              setPwdError("");
            }}
            error={pwdError}
          />
          <Button type="submit" variant="primary" fullWidth>
            Update Password
          </Button>
        </form>
      </Modal>
    </MobileShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<MobileShell showNav />}>
      <ProfileContent />
    </Suspense>
  );
}
