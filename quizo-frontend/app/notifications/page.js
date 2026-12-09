"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, BellOff, CheckCheck, Radio, Sparkles, Trophy } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { notificationsApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";

const ICON_MAP = {
  live: { Icon: Radio, tone: "bg-brand-lime-soft text-badge-lime-ink" },
  score: { Icon: Trophy, tone: "bg-brand-orange-soft text-badge-orange-ink" },
  poll: { Icon: BarChart3, tone: "bg-tint-blue text-badge-info-ink" },
  system: { Icon: Sparkles, tone: "bg-tint-lavender text-badge-purple-ink" },
};

/**
 * C-06: Notifications Screen
 * Chronological alert list with unread indicators, All/Unread filter,
 * mark-all-read action, and caught-up empty state.
 */
export default function NotificationsPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("all");

  useEffect(() => {
    let active = true;
    notificationsApi
      .list()
      .then((data) => {
        if (active) setItems(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unreadCount = items.filter((n) => n.unread).length;
  const displayed = tab === "unread" ? items.filter((n) => n.unread) : items;

  const handleMarkAllRead = async () => {
    triggerHaptic("light");
    try {
      const updated = await notificationsApi.markAllRead();
      setItems(Array.isArray(updated) ? updated : []);
      toast({ title: "All notifications marked as read", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not mark notifications read",
        description: err?.message || "Please try again.",
        variant: "error",
      });
    }
  };

  const handleTapItem = async (item) => {
    triggerHaptic("light");
    if (item.unread) {
      try {
        const updated = await notificationsApi.markOneRead(item.id);
        if (Array.isArray(updated)) setItems(updated);
      } catch {
        // Still allow navigation even if marking read fails transiently
      }
    }
    if (item.actionType === "quiz" && item.actionCode) {
      router.push(`/lobby?code=${item.actionCode}`);
    } else if (item.actionType === "poll" && item.actionCode) {
      router.push(`/poll?code=${item.actionCode}`);
    } else if (item.actionType === "results" && item.actionCode) {
      router.push(`/results?code=${item.actionCode}`);
    } else if (item.actionType === "battle" && item.actionCode) {
      router.push(`/battle?code=${item.actionCode}`);
    } else if (item.actionType === "daily") {
      router.push("/daily-challenge");
    }
  };

  return (
    <MobileShell showNav unreadCount={unreadCount}>
      <AppHeader />
      <div className="space-y-4 px-4 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-[-0.02em]">Notifications</h1>
              {unreadCount > 0 && (
                <Badge variant="orange" className="num-tabular">
                  {unreadCount} new
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-ink-secondary">
              Session invites, scores & poll updates
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-[12px] font-bold text-ink shadow-xs transition active:scale-95"
            >
              <CheckCheck className="h-3.5 w-3.5 text-state-success" />
              Mark read
            </button>
          )}
        </div>

        {/* All / Unread Toggle */}
        <div className="grid grid-cols-2 rounded-full bg-subtle p-1">
          {[
            { id: "all", label: "All Alerts" },
            { id: "unread", label: `Unread (${unreadCount})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-10 rounded-full text-[13px] font-bold transition ${
                tab === t.id
                  ? "bg-action-plum text-action-plum-ink shadow-sm"
                  : "text-ink-secondary"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Notification List */}
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="You're All Caught Up"
            description="No unread notifications right now. Live session invites will appear here."
            actionLabel={tab === "unread" ? "View All Alerts" : undefined}
            onAction={tab === "unread" ? () => setTab("all") : undefined}
          />
        ) : (
          <div className="space-y-2.5 pb-2">
            {displayed.map((item) => {
              const cfg = ICON_MAP[item.type] || ICON_MAP.system;
              const Icon = cfg.Icon;

              return (
                <Card
                  key={item.id}
                  onClick={() => handleTapItem(item)}
                  className={`flex items-start gap-3 ${
                    item.unread ? "border-l-4 border-l-[#FF7A00]" : "opacity-90"
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${cfg.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[14px] font-bold leading-snug text-ink">{item.title}</p>
                      <span className="shrink-0 text-[11px] font-medium text-ink-muted">
                        {item.timeLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">
                      {item.body}
                    </p>
                  </div>

                  {item.unread && (
                    <span
                      aria-label="Unread"
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#F5820D]"
                    />
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
