"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  Search,
  Trash2,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { bookmarkApi } from "@/lib/api";
import { triggerHaptic } from "@/lib/device";

const LETTERS = ["A", "B", "C", "D", "E"];
const SOURCE_FILTERS = [
  { id: "all", label: "All" },
  { id: "quiz", label: "Quizzes" },
  { id: "daily", label: "Daily" },
  { id: "battle", label: "Battle" },
];

/**
 * Saved Questions / Bookmarks Screen (/saved)
 * Revisit bookmarked difficult questions with self-test reveal toggle & explanations.
 */
export default function SavedQuestionsPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [revealedIds, setRevealedIds] = useState({});

  useEffect(() => {
    let active = true;
    bookmarkApi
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSource = sourceFilter === "all" || item.sourceType === sourceFilter;
      const matchesQuery =
        !q ||
        String(item.prompt || "").toLowerCase().includes(q) ||
        String(item.sessionTitle || "").toLowerCase().includes(q);
      return matchesSource && matchesQuery;
    });
  }, [items, query, sourceFilter]);

  const toggleReveal = (id) => {
    triggerHaptic("light");
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRemove = async (id) => {
    triggerHaptic("light");
    try {
      await bookmarkApi.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast({ title: "Removed from Saved Questions", variant: "info" });
    } catch (err) {
      toast({ title: "Could not remove bookmark", description: err.message, variant: "error" });
    }
  };

  return (
    <MobileShell showNav>
      <TopBar
        title="Saved Questions"
        subtitle={`${items.length} bookmarked for review`}
        onBack={() => router.push("/home")}
        rightSlot={
          filtered.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                const allRevealed = filtered.every((x) => revealedIds[x.id]);
                const next = {};
                if (!allRevealed) {
                  for (const x of filtered) next[x.id] = true;
                }
                setRevealedIds(next);
              }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-[11.5px] font-bold text-ink shadow-xs"
            >
              {filtered.every((x) => revealedIds[x.id]) ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide All
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Reveal All
                </>
              )}
            </button>
          ) : null
        }
      />

      <div className="space-y-4 px-4 pb-8 pt-2">
        {/* Search Bar */}
        <div className="quizo-input-wrap flex min-h-11.5 items-center gap-2.5 rounded-2xl border px-3.5">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bookmarked questions..."
            className="quizo-input-field w-full bg-transparent text-[14px] focus:outline-none"
          />
        </div>

        {/* Source Filter Chips */}
        <div className="grid grid-cols-4 rounded-full bg-subtle p-1">
          {SOURCE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setSourceFilter(f.id);
              }}
              className={`min-h-9 cursor-pointer rounded-full text-[12px] font-bold transition ${
                sourceFilter === f.id
                  ? "bg-[#0A1D4D] text-white shadow-xs dark:bg-[#FF7A00]"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No Saved Questions Yet"
            description="Tap the Save icon on any tricky question during a Quiz, Daily Challenge, or Battle to revisit it here."
            actionLabel="Try Daily Challenge"
            onAction={() => router.push("/daily-challenge")}
          />
        ) : (
          <div className="space-y-3.5">
            {filtered.map((item, idx) => {
              const isRevealed = Boolean(revealedIds[item.id]);
              return (
                <Card key={item.id} padding="md" className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#EAF1FD] px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A8A] dark:bg-[#1E3A8A]/35 dark:text-[#93C5FD]">
                        #{idx + 1} • {item.sourceType === "daily" ? "Daily Challenge" : item.sourceType === "battle" ? "Quiz Battle" : "Quiz"}
                      </span>
                      {item.sessionTitle && (
                        <span className="truncate text-[11.5px] font-semibold text-ink-secondary">
                          {item.sessionTitle}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label="Remove saved question"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-state-error-bg text-state-error transition hover:opacity-85"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="text-[15px] font-extrabold leading-relaxed text-ink">
                    {item.prompt}
                  </p>

                  {item.imageUrl && (
                    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt="Saved question visual"
                        className="mx-auto max-h-44 w-full rounded-xl object-contain"
                      />
                    </div>
                  )}

                  {/* Options List */}
                  <div className="space-y-1.5">
                    {(item.options || []).map((opt, optIdx) => {
                      const isCorrect = isRevealed && optIdx === item.correctIndex;
                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[13px] transition ${
                            isCorrect
                              ? "border-[#86EFAC] bg-[#E8F7F0] font-bold text-ink dark:border-[#4ADE80]/50 dark:bg-[#15803D]/25"
                              : "border-border-subtle bg-canvas font-medium text-ink-secondary"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                              isCorrect
                                ? "bg-[#22A06B] text-white"
                                : "bg-[#EAF1FD] text-[#1E3A8A] dark:bg-[#1E2B4A] dark:text-[#93C5FD]"
                            }`}
                          >
                            {LETTERS[optIdx] || optIdx + 1}
                          </span>
                          <span className="min-w-0 flex-1 wrap-anywhere">{opt}</span>
                          {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22A06B] dark:text-[#4ADE80]" />}
                        </div>
                      );
                    })}
                  </div>

                  {isRevealed && item.explanation && (
                    <div className="rounded-2xl border border-[#C9D6EE] bg-[#EAF1FD] p-3 text-[12.5px] leading-relaxed text-ink-secondary dark:border-[#3B82F6]/35 dark:bg-[#1E3A8A]/25">
                      <p className="mb-1 flex items-center gap-1.5 font-extrabold text-ink">
                        <Lightbulb className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#60A5FA]" />
                        Explanation
                      </p>
                      {item.explanation}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleReveal(item.id)}
                    className={`flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[12.5px] font-bold transition ${
                      isRevealed
                        ? "bg-subtle text-ink-secondary hover:text-ink"
                        : "bg-[#FFF3E6] text-[#F56E00] hover:bg-[#FFE5C7] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74] dark:hover:bg-[#FF7A00]/30"
                    }`}
                  >
                    {isRevealed ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide Answer
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Reveal Correct Answer & Explanation
                      </>
                    )}
                  </button>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
