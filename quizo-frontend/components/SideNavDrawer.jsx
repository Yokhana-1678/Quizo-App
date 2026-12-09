"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Bookmark,
  ChevronRight,
  Crown,
  FilePlus2,
  Flame,
  History,
  Home,
  LogOut,
  Settings,
  Swords,
  Trophy,
  User,
  X,
} from "lucide-react";
import { authApi, notificationsApi, userApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";
import { useToast } from "@/components/ToastProvider";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";

/**
 * SideNavDrawer — Quizo Dashboard Side Navigation matching Image 2:
 * - Top User Profile Card (deep navy initial circle, real user name & role, chevron)
 * - MAIN MENU: Home (warm peach active pill + left orange bar), Create Quiz, Create Poll,
 *   Daily Challenge, Quiz Battle, Saved Questions
 * - ACTIVITY: Alerts (with orange unread count pill), History, Ranking, Leaderboard
 * - ACCOUNT: Profile, Settings
 * - Bottom soft peach Logout pill CTA
 */
export function SideNavDrawer({ open, onClose, unreadCount: propUnread }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const { profile: firebaseProfile } = useFirebaseAuth();

  const [loadedUser, setUser] = useState(null);
  const [fetchedUnread, setFetchedUnread] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      userApi.getProfile().catch(() => null),
      notificationsApi.list().catch(() => []),
    ]).then(([profile, alerts]) => {
      if (!active) return;
      if (profile) setUser(profile);
      if (Array.isArray(alerts)) {
        setFetchedUnread(alerts.filter((a) => a.unread).length);
      }
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const user =
    firebaseProfile?.uid && (!loadedUser || !loadedUser.email)
      ? { ...(loadedUser || {}), ...firebaseProfile }
      : loadedUser;
  const displayUnread =
    typeof fetchedUnread === "number"
      ? fetchedUnread
      : typeof propUnread === "number"
        ? propUnread
        : 0;
  const displayName = user?.name || "Guest User";
  const displayRole = user?.department || "Student";
  const initial = (String(displayName).trim()[0] || "Q").toUpperCase();

  const isRouteActive = (href) => {
    const cleanHref = href.split("?")[0];
    return pathname === cleanHref || pathname === `${cleanHref}/`;
  };

  const handleLogout = async () => {
    triggerHaptic("medium");
    try {
      await authApi.logout();
    } finally {
      onClose();
      toast({ title: "Signed out", variant: "info" });
      router.replace("/auth?tab=login");
    }
  };

  const mainMenu = [
    { href: "/home", label: "Home", icon: Home, fillOnActive: true },
    { href: "/create?mode=quiz", label: "Create Quiz", icon: FilePlus2 },
    { href: "/create?mode=poll", label: "Create Poll", icon: BarChart3 },
    { href: "/daily-challenge", label: "Daily Challenge", icon: Flame },
    { href: "/battle", label: "Quiz Battle", icon: Swords },
    { href: "/saved", label: "Saved Questions", icon: Bookmark },
  ];

  const activityMenu = [
    { href: "/notifications", label: "Alerts", icon: Bell, badge: displayUnread },
    { href: "/history", label: "History", icon: History },
    { href: "/ranking", label: "Ranking", icon: Trophy },
    { href: "/ranking?tab=leaderboard", label: "Leaderboard", icon: Crown },
  ];

  const accountMenu = [
    { href: "/profile", label: "Profile", icon: User },
    { href: "/profile?section=settings", label: "Settings", icon: Settings },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label="Quizo Dashboard Navigation"
    >
      {/* Dimmed backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#0A1D4D]/40 backdrop-blur-[2px] transition-opacity"
      />

      {/* Drawer constrained cleanly within mobile frame width */}
      <div className="relative z-10 flex w-full max-w-107.5 pointer-events-none">
        <aside className="pointer-events-auto flex h-dvh w-[82%] max-w-76 flex-col bg-surface px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[12px_0_36px_rgba(10,29,77,0.18)] dark:border-r dark:border-border-subtle dark:shadow-[12px_0_36px_rgba(0,0,0,0.65)]">
          {/* Top User Profile Card */}
          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              className="flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-2xl border border-border-subtle bg-canvas px-3 py-2.5 shadow-[0_2px_8px_rgba(15,31,77,0.04)] transition hover:border-[#C9D6EE] active:scale-[0.99] dark:hover:border-border-strong"
            >
              <div className="flex min-w-0 items-center gap-3">
                {user?.avatarUrl || user?.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl || user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-10.5 w-10.5 shrink-0 rounded-full object-cover ring-2 ring-surface"
                  />
                ) : (
                  <div className="flex h-10.5 w-10.5 shrink-0 items-center justify-center rounded-full bg-[#0A2558] text-[16px] font-extrabold text-white dark:bg-[#2563EB]">
                    {initial}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-extrabold leading-tight text-ink">
                    {displayName}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] font-medium text-ink-secondary">
                    {displayRole}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4.5 w-4.5 shrink-0 text-ink-secondary" />
            </Link>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-subtle text-ink-secondary transition hover:text-ink active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Menu Sections */}
          <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
            {/* MAIN MENU */}
            <div>
              <p className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-muted">
                Main Menu
              </p>
              <div className="space-y-1">
                {mainMenu.map((item) => (
                  <DrawerLink
                    key={item.href}
                    item={item}
                    active={
                      item.href === "/create?mode=quiz"
                        ? false
                        : item.href === "/create?mode=poll"
                          ? false
                          : isRouteActive(item.href)
                    }
                    onSelect={onClose}
                  />
                ))}
              </div>
            </div>

            <div className="h-px bg-border-subtle" />

            {/* ACTIVITY */}
            <div>
              <p className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-muted">
                Activity
              </p>
              <div className="space-y-1">
                {activityMenu.map((item) => (
                  <DrawerLink
                    key={item.href}
                    item={item}
                    active={
                      item.href.includes("tab=leaderboard")
                        ? false
                        : isRouteActive(item.href)
                    }
                    onSelect={onClose}
                  />
                ))}
              </div>
            </div>

            <div className="h-px bg-border-subtle" />

            {/* ACCOUNT */}
            <div>
              <p className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-muted">
                Account
              </p>
              <div className="space-y-1">
                {accountMenu.map((item) => (
                  <DrawerLink
                    key={item.href}
                    item={item}
                    active={
                      item.href.includes("section=settings")
                        ? false
                        : isRouteActive(item.href)
                    }
                    onSelect={onClose}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Full-Width Soft Peach Logout Button */}
          <div className="mt-3 pt-2">
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FFF1E0] px-5 text-[14.5px] font-extrabold text-[#FF7A00] transition hover:bg-[#FFE5C7] active:scale-[0.985] dark:bg-[#FF7A00]/20 dark:text-[#FFB866] dark:hover:bg-[#FF7A00]/30"
            >
              <LogOut className="h-4.5 w-4.5 stroke-[2.2]" />
              <span>Logout</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function DrawerLink({ item, active, onSelect }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={() => {
        triggerHaptic("light");
        onSelect();
      }}
      className={`relative flex min-h-11.5 items-center justify-between gap-3 overflow-hidden rounded-2xl px-3.5 text-[14.5px] font-bold transition duration-150 active:scale-[0.99] ${
        active
          ? "bg-[#FFF1E0] text-[#0F1F4D] dark:bg-[#FF7A00]/20 dark:text-white"
          : "text-ink hover:bg-subtle"
      }`}
    >
      {/* Left orange vertical pill indicator on active item */}
      {active && (
        <span
          aria-hidden="true"
          className="absolute bottom-1.5 left-0 top-1.5 w-1.5 rounded-r-full bg-[#FF7A00]"
        />
      )}

      <span className="flex min-w-0 items-center gap-3.5">
        <Icon
          className={`h-5 w-5 shrink-0 ${
            active
              ? item.fillOnActive
                ? "fill-[#FF7A00] stroke-[#FF7A00]"
                : "stroke-[#FF7A00] stroke-[2.2]"
              : "stroke-current stroke-[1.9]"
          }`}
        />
        <span className="truncate">{item.label}</span>
      </span>

      {item.badge > 0 && (
        <span className="num-tabular flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#FF7A00] px-1.5 text-[11.5px] font-extrabold text-white">
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      )}
    </Link>
  );
}
