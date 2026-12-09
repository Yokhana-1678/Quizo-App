"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Award, Bell, Crown, Flame, Swords, Trophy } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { notificationsApi, rankingApi, userApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";

function RankingContent({ initialTab }) {
  const router = useRouter();

  const [rankings, setRankings] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tab, setTab] = useState(initialTab); // "points" | "streak"
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      rankingApi.list().catch(() => []),
      userApi.getProfile().catch(() => null),
      notificationsApi.list().catch(() => []),
    ])
      .then(([list, me, alerts]) => {
        if (!active) return;
        setRankings(Array.isArray(list) ? list : []);
        setCurrentUser(me);
        setUnreadCount(Array.isArray(alerts) ? alerts.filter((a) => a.unread).length : 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sorted = useMemo(() => {
    const copy = [...rankings];
    if (tab === "streak") {
      copy.sort((a, b) => {
        if (b.currentStreakDays !== a.currentStreakDays) {
          return b.currentStreakDays - a.currentStreakDays;
        }
        return b.totalPoints - a.totalPoints;
      });
    } else {
      copy.sort((a, b) => b.totalPoints - a.totalPoints);
    }
    return copy.map((entry, idx) => ({ ...entry, displayRank: idx + 1 }));
  }, [rankings, tab]);

  const top1 = sorted[0];
  const top2 = sorted[1];
  const top3 = sorted[2];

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
            Ranking &amp; <span className="text-[#FF7A00]">Leaderboard</span>
          </h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            Live points from quizzes, Daily Challenges &amp; Quiz Battles
          </p>
        </div>

        {/* Points vs Streaks Tab Switcher */}
        <div className="grid grid-cols-2 rounded-full bg-subtle p-1">
          {[
            { id: "points", label: "Top Points" },
            { id: "streak", label: "Streak Leaders" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setTab(item.id);
              }}
              className={`min-h-10 cursor-pointer rounded-full text-[13px] font-extrabold transition ${
                tab === item.id
                  ? "bg-[#0A1D4D] text-white shadow-xs dark:bg-[#FF7A00]"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No Rankings Yet"
            description="Complete a Daily Challenge, Quiz, or Real-Time Battle to claim the #1 spot on the leaderboard."
            actionLabel="Play Daily Challenge"
            onAction={() => router.push("/daily-challenge")}
          />
        ) : (
          <>
            {/* Top 3 Podium */}
            <Card padding="md" className="animate-fade-up">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                  <Crown className="h-4.5 w-4.5 text-[#FF7A00]" />
                  Top Performers
                </h2>
                <span className="num-tabular text-[12px] font-semibold text-ink-secondary">
                  {sorted.length} {sorted.length === 1 ? "player" : "players"}
                </span>
              </div>

              <div className="grid grid-cols-3 items-end gap-2 pt-3 text-center">
                <PodiumBar place={2} entry={top2} tab={tab} height="h-18" />
                <PodiumBar place={1} entry={top1} tab={tab} height="h-24" isFirst />
                <PodiumBar place={3} entry={top3} tab={tab} height="h-14" />
              </div>
            </Card>

            {/* Full Live Standings */}
            <Card padding="md" className="space-y-2.5">
              <h2 className="text-[15px] font-extrabold text-ink">All Standings</h2>
              <div className="space-y-2">
                {sorted.map((entry) => {
                  const isMe = currentUser?.id && entry.id === currentUser.id;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 ${
                        isMe
                          ? "border-[#FF7A00] bg-[#FFF5E6] dark:bg-[#FF7A00]/18"
                          : "border-border-subtle bg-canvas"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="num-tabular w-6 text-center text-[13px] font-extrabold text-ink">
                          #{entry.displayRank}
                        </span>
                        <Avatar name={entry.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-extrabold text-ink">
                            {entry.name} {isMe ? "(You)" : ""}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink-secondary">
                            <span className="num-tabular inline-flex items-center gap-0.5">
                              <Flame className="h-3 w-3 text-[#FF7A00]" />
                              {entry.currentStreakDays}d
                            </span>
                            <span className="num-tabular inline-flex items-center gap-0.5">
                              <Swords className="h-3 w-3 text-[#1E3A8A] dark:text-[#60A5FA]" />
                              {entry.battleWins}W
                            </span>
                            <span className="num-tabular inline-flex items-center gap-0.5">
                              <Award className="h-3 w-3 text-[#15803D] dark:text-[#4ADE80]" />
                              {entry.badgeCount}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="num-tabular text-[14px] font-extrabold text-[#FF7A00]">
                          {tab === "streak"
                            ? `${entry.currentStreakDays}d`
                            : `${entry.totalPoints} pts`}
                        </p>
                        <p className="num-tabular text-[10.5px] font-medium text-ink-secondary">
                          {entry.avgAccuracy}% acc
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </>
        )}
      </div>
    </MobileShell>
  );
}

function PodiumBar({ place, entry, tab, height, isFirst = false }) {
  if (!entry) return <div />;
  return (
    <div className="flex flex-col items-center">
      {isFirst && <Crown className="mb-1 h-5 w-5 text-[#FF7A00]" />}
      <Avatar name={entry.name} size={isFirst ? "md" : "sm"} />
      <p className="mt-1.5 w-full truncate text-[12px] font-extrabold text-ink">
        {String(entry.name || "Player").split(" ")[0]}
      </p>
      <p className="num-tabular text-[11px] font-bold text-ink-secondary">
        {tab === "streak" ? `${entry.currentStreakDays}d` : `${entry.totalPoints} pts`}
      </p>
      <div
        className={`mt-2 flex w-full items-center justify-center rounded-t-2xl font-extrabold ${height} ${
          isFirst
            ? "bg-[#FF7A00] text-white"
            : place === 2
              ? "bg-podium-2-bg text-podium-2-ink"
              : "bg-podium-3-bg text-podium-3-ink"
        }`}
      >
        <span className="num-tabular text-[17px]">#{place}</span>
      </div>
    </div>
  );
}

function RankingRouter() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || "";
  const initialTab = tabParam === "leaderboard" ? "streak" : "points";
  return <RankingContent key={initialTab} initialTab={initialTab} />;
}

export default function RankingPage() {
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
      <RankingRouter />
    </Suspense>
  );
}
