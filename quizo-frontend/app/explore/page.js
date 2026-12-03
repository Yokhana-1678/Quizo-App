"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  CheckCircle2,
  Flame,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/Card";
import { SkeletonSessionCard } from "@/components/Skeleton";
import {
  battleApi,
  bookmarkApi,
  dailyChallengeApi,
  notificationsApi,
} from "@/lib/api";
import { triggerHaptic } from "@/lib/device";

export default function ExplorePage() {
  const router = useRouter();
  const [daily, setDaily] = useState(null);
  const [bookmarksCount, setBookmarksCount] = useState(0);
  const [battles, setBattles] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      dailyChallengeApi.getToday().catch(() => null),
      bookmarkApi.list().catch(() => []),
      battleApi.list().catch(() => []),
      notificationsApi.list().catch(() => []),
    ])
      .then(([dc, bms, btl, alerts]) => {
        if (!active) return;
        setDaily(dc);
        setBookmarksCount(Array.isArray(bms) ? bms.length : 0);
        setBattles(Array.isArray(btl) ? btl : []);
        setUnreadCount(Array.isArray(alerts) ? alerts.filter((a) => a.unread).length : 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeBattlesCount = battles.filter((b) => b.status !== "finished").length;

  return (
    <MobileShell showNav unreadCount={unreadCount}>
      <AppHeader
        rightSlot={
          <Link
            href="/notifications"
            onClick={() => triggerHaptic("light")}
            aria-label="Notifications"
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-border-subtle bg-surface text-ink shadow-card transition active:scale-95"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-home-orange ring-2 ring-surface" />
            )}
          </Link>
        }
      />

      <div className="space-y-4 px-4 pt-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">
            Explore <span className="text-[#FF7A00]">Arena</span>
          </h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            Daily challenges, friend battles &amp; saved study bookmarks
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : (
          <>
            {/* 1. Daily Challenge Spotlight */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                router.push("/daily-challenge");
              }}
              className="w-full cursor-pointer overflow-hidden rounded-3xl bg-linear-to-br from-[#0A1D4D] via-[#122D6E] to-[#1E3A8A] p-5 text-left text-white shadow-[0_12px_28px_rgba(10,29,77,0.2)] transition active:scale-[0.985]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF7A00] px-3 py-1 text-[11px] font-extrabold">
                  <Sparkles className="h-3.5 w-3.5" />
                  Daily Challenge
                </span>
                {daily?.completedToday ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#22A06B] px-2.5 py-1 text-[11px] font-bold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                  </span>
                ) : (
                  <span className="num-tabular rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-[#FFD166]">
                    +{daily?.bonusPoints || 150} Bonus Pts
                  </span>
                )}
              </div>

              <h2 className="mt-3 text-[19px] font-extrabold leading-snug">
                {daily?.title || "Today's Daily Challenge"}
              </h2>
              <p className="mt-1 text-[12.5px] text-white/80">
                One fresh challenge every day • Grow your streak &amp; unlock badges
              </p>

              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-3 text-[12px] font-bold text-white/90">
                  <span className="num-tabular inline-flex items-center gap-1">
                    <Flame className="h-4 w-4 text-[#FFB866]" />
                    {daily?.streak?.currentStreakDays || 0}d Streak
                  </span>
                  <span className="num-tabular inline-flex items-center gap-1">
                    <Award className="h-4 w-4 text-[#4ADE80]" />
                    {daily?.unlockedBadgeIds?.length || 0} Badges
                  </span>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0A1D4D]">
                  <ArrowRight className="h-4.5 w-4.5" />
                </span>
              </div>
            </button>

            {/* 2. Real-Time Quiz Battle Card */}
            <Card
              tint="amber"
              padding="lg"
              onClick={() => {
                triggerHaptic("medium");
                router.push("/battle");
              }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF7A00] text-white shadow-xs">
                  <Swords className="h-5.5 w-5.5" />
                </span>
                <span className="num-tabular inline-flex items-center gap-1 rounded-full border border-transparent bg-surface/95 px-3 py-1 text-[11.5px] font-extrabold text-[#C25E00] dark:border-[#FF7A00]/30 dark:text-[#FDBA74]">
                  <Users className="h-3.5 w-3.5" />
                  {activeBattlesCount} Active {activeBattlesCount === 1 ? "Battle" : "Battles"}
                </span>
              </div>
              <div>
                <h2 className="text-[17px] font-extrabold text-ink">
                  Real-Time Quiz Battle
                </h2>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-secondary">
                  Challenge friends with a 6-digit Battle Code, compete live question by question,
                  and crown the winner!
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#FF7A00] dark:text-[#FB923C]">
                <span>Enter Battle Arena</span>
                <ArrowRight className="h-4 w-4" />
              </div>
            </Card>

            {/* 3. Saved Questions Card */}
            <Card
              tint="blue"
              padding="lg"
              onClick={() => {
                triggerHaptic("light");
                router.push("/saved");
              }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0A1D4D] text-white shadow-xs dark:bg-[#2563EB]">
                  <Bookmark className="h-5.5 w-5.5" />
                </span>
                <span className="num-tabular rounded-full border border-transparent bg-surface/95 px-3 py-1 text-[11.5px] font-extrabold text-[#1E3A8A] dark:border-[#60A5FA]/30 dark:text-[#93C5FD]">
                  {bookmarksCount} Saved
                </span>
              </div>
              <div>
                <h2 className="text-[17px] font-extrabold text-ink">Saved Questions</h2>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-secondary">
                  Bookmark difficult questions during any quiz, challenge, or battle and revisit
                  them with answer reveal &amp; explanations.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E3A8A] dark:text-[#60A5FA]">
                <span>Review Bookmarks</span>
                <ArrowRight className="h-4 w-4" />
              </div>
            </Card>
          </>
        )}
      </div>
    </MobileShell>
  );
}
