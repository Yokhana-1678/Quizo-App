"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, History as HistoryIcon, Search, Trophy, Users } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { notificationsApi, sessionApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "hosted", label: "Hosted" },
  { id: "joined", label: "Joined" },
];

/**
 * T4-07: My Quiz & Poll History Screen
 * Displays hosted & joined sessions with All/Hosted/Joined filters, search,
 * Reference Image 4 pastel stat tiles, and quick summary modal.
 */
export default function HistoryPage() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      sessionApi.getHistory().catch(() => []),
      notificationsApi.list().catch(() => []),
    ])
      .then(([hist, alerts]) => {
        if (!active) return;
        setItems(Array.isArray(hist) ? hist : []);
        setUnreadCount((Array.isArray(alerts) ? alerts : []).filter((a) => a.unread).length);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesRole = filter === "all" || item.role === filter;
      const matchesQuery =
        !q ||
        String(item.title || "").toLowerCase().includes(q) ||
        String(item.code || "").includes(q);
      return matchesRole && matchesQuery;
    });
  }, [items, filter, query]);

  const hostedCount = items.filter((i) => i.role === "hosted").length;
  const joinedCount = items.filter((i) => i.role === "joined").length;

  return (
    <MobileShell showNav unreadCount={unreadCount}>
      <AppHeader />
      <div className="space-y-4 px-4 pt-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">
            My <span className="text-[#F5820D]">History</span>
          </h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            Track your completed quizzes and hosted polls
          </p>
        </div>

        {/* Reference Image 4 Pastel Summary Cards */}
        <div className="grid grid-cols-3 gap-2.5">
          <Card tint="blue" padding="sm">
            <p className="num-tabular text-[20px] font-extrabold text-ink">
              {String(items.length).padStart(2, "0")}
            </p>
            <p className="text-[11px] font-semibold text-ink-secondary">Total</p>
          </Card>
          <Card tint="mint" padding="sm">
            <p className="num-tabular text-[20px] font-extrabold text-ink">
              {String(joinedCount).padStart(2, "0")}
            </p>
            <p className="text-[11px] font-semibold text-ink-secondary">Joined</p>
          </Card>
          <Card tint="amber" padding="sm">
            <p className="num-tabular text-[20px] font-extrabold text-ink">
              {String(hostedCount).padStart(2, "0")}
            </p>
            <p className="text-[11px] font-semibold text-ink-secondary">Hosted</p>
          </Card>
        </div>

        {/* Search Input */}
        <div className="quizo-input-wrap flex min-h-11.5 items-center gap-2.5 rounded-2xl border px-3.5">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by session title or code..."
            className="quizo-input-field w-full bg-transparent text-[14px] focus:outline-none"
          />
        </div>

        {/* Filter Chips */}
        <div className="grid grid-cols-3 rounded-full bg-subtle p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setFilter(f.id);
              }}
              className={`min-h-10 rounded-full text-[13px] font-bold transition ${
                filter === f.id
                  ? "bg-action-plum text-action-plum-ink shadow-sm"
                  : "text-ink-secondary"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Session List */}
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={HistoryIcon}
            title="No Sessions Found"
            description={
              query
                ? "Try clearing your search or switching the filter."
                : "Join or create a quiz or poll to see your history here."
            }
            actionLabel={query ? "Clear Search" : "Join a Session"}
            onAction={() => (query ? setQuery("") : router.push("/home"))}
          />
        ) : (
          <div className="space-y-3 pb-2">
            {filtered.map((item) => (
              <Card
                key={item.id}
                onClick={() => {
                  triggerHaptic("light");
                  setSelectedItem(item);
                }}
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.type === "poll" ? "orange" : "lime"}>
                      {item.type === "poll" ? "Poll" : "Quiz"}
                    </Badge>
                    <Badge variant={item.role === "hosted" ? "navy" : "neutral"}>
                      {item.role === "hosted" ? "Hosted" : "Joined"}
                    </Badge>
                    <span className="text-[11px] font-medium text-ink-muted">
                      {item.dateLabel}
                    </span>
                  </div>

                  <h2 className="mt-2 truncate text-[15px] font-bold text-ink">{item.title}</h2>

                  <p className="num-tabular mt-1 text-[12px] text-ink-secondary">
                    {item.type === "poll"
                      ? `${item.responseCount ?? item.participantCount} responses • Code ${item.code}`
                      : item.role === "joined"
                        ? `${item.score ?? 0} pts • ${item.accuracy ?? 0}% accuracy • Rank #${item.rank ?? "—"}`
                        : `${item.participantCount} trainees • ${item.avgAccuracy ?? 0}% avg accuracy`}
                  </p>
                </div>

                <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" />
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Quick Summary Modal */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title || "Session Summary"}
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant={selectedItem.type === "poll" ? "orange" : "lime"}>
                {selectedItem.type === "poll" ? "Poll" : "Quiz"}
              </Badge>
              <Badge variant="navy">{selectedItem.role === "hosted" ? "Hosted" : "Joined"}</Badge>
              <span className="num-tabular text-[12px] font-semibold text-ink-secondary">
                Code {selectedItem.code}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Card tint="blue" padding="sm">
                <p className="text-[11px] font-semibold text-ink-secondary">
                  {selectedItem.type === "poll" ? "Total Responses" : "Participants"}
                </p>
                <p className="num-tabular mt-1 flex items-center gap-1.5 text-[20px] font-extrabold">
                  <Users className="h-4 w-4" />
                  {selectedItem.participantCount}
                </p>
              </Card>

              <Card tint="mint" padding="sm">
                <p className="text-[11px] font-semibold text-ink-secondary">
                  {selectedItem.type === "poll" ? "Questions" : "Score / Avg"}
                </p>
                <p className="num-tabular mt-1 flex items-center gap-1.5 text-[20px] font-extrabold">
                  <Trophy className="h-4 w-4 text-[#F5820D]" />
                  {selectedItem.type === "poll"
                    ? selectedItem.questionCount
                    : selectedItem.score !== undefined && selectedItem.score !== null
                      ? `${selectedItem.score} pts`
                      : `${selectedItem.avgAccuracy ?? 0}%`}
                </p>
              </Card>
            </div>

            <Button
              variant="plum"
              fullWidth
              onClick={() => {
                const target =
                  selectedItem.type === "poll"
                    ? `/poll?code=${selectedItem.code}`
                    : selectedItem.role === "hosted"
                      ? `/results?code=${selectedItem.code}&host=1`
                      : `/results?code=${selectedItem.code}`;
                setSelectedItem(null);
                router.push(target);
              }}
            >
              {selectedItem.type === "poll" ? "Open Poll Results" : "View Leaderboard"}
            </Button>
          </div>
        )}
      </Modal>
    </MobileShell>
  );
}
