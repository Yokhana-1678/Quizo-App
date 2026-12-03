"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Crown, Flame, Home, ListChecks, Target, Trophy, XCircle } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { sessionApi } from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

function ResultsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getLastResult(code)
      .then((data) => {
        if (!active) return;
        setResult(data);
        playSound("complete");
        triggerHaptic("success");
      })
      .catch(() => {
        if (active) setResult(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const board = result?.leaderboard || [];
  const top1 = board[0];
  const top2 = board[1];
  const top3 = board[2];

  return (
    <MobileShell>
      <ConfettiBurst active={!loading && Boolean(result)} />
      <TopBar
        title="Result & Leaderboard"
        onBack={() => router.push("/home")}
        rightSlot={
          result && (
            <Badge variant="lime" className="num-tabular">
              #{result.rank}
            </Badge>
          )
        }
      />

      <div className="space-y-4 px-4 pb-10 pt-1">
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : !result ? (
          <EmptyState
            icon={Trophy}
            title="No Results Yet"
            description="Complete a quiz session to view your score and leaderboard rankings here."
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            {/* Personal Score Hero Card (Deep Midnight Navy + Quizo Orange/Emerald) */}
            <Card tint="navy" padding="lg" className="animate-fade-up">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-[#FF8A00]/20 px-2.5 py-1 text-[11px] font-bold text-[#FFB866]">
                  Session Complete
                </span>
                <span className="num-tabular text-[12px] font-semibold text-white/80">
                  Room {result.code}
                </span>
              </div>

              <h2 className="mt-2.5 text-[18px] font-extrabold text-white">{result.title}</h2>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
                <div>
                  <p className="num-tabular text-[22px] font-extrabold text-[#FFB866]">
                    {result.score}
                  </p>
                  <p className="text-[11px] font-medium text-white/75">Total Pts</p>
                </div>
                <div className="border-x border-white/15">
                  <p className="num-tabular flex items-center justify-center gap-1 text-[22px] font-extrabold text-white">
                    <Target className="h-4 w-4 text-[#4ADE80]" />
                    {result.accuracy}%
                  </p>
                  <p className="text-[11px] font-medium text-white/75">Accuracy</p>
                </div>
                <div>
                  <p className="num-tabular flex items-center justify-center gap-1 text-[22px] font-extrabold text-[#FF9436]">
                    <Flame className="h-4 w-4" />
                    {result.maxStreak}x
                  </p>
                  <p className="text-[11px] font-medium text-white/75">Best Streak</p>
                </div>
              </div>
            </Card>

            {/* Top 3 Podium Reveal */}
            {board.length > 0 && (
              <Card padding="md" className="animate-fade-up">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-[16px] font-bold">
                    <Trophy className="h-4 w-4 text-[#F5820D]" />
                    Top 3 Podium
                  </h3>
                  <span className="num-tabular text-[12px] font-semibold text-ink-secondary">
                    {result.totalParticipants} players
                  </span>
                </div>

                <div className="grid grid-cols-3 items-end gap-2 pt-3 text-center">
                  <PodiumSlot place={2} entry={top2} height="h-20" />
                  <PodiumSlot place={1} entry={top1} height="h-26" isFirst />
                  <PodiumSlot place={3} entry={top3} height="h-16" />
                </div>
              </Card>
            )}

            {/* Full Participant Rank List */}
            <Card padding="md">
              <h3 className="mb-3 text-[15px] font-bold">Full Rankings</h3>
              <div className="space-y-2">
                {board.map((entry, idx) => (
                  <div
                    key={entry.id || `${entry.name}-${idx}`}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 ${
                      entry.isCurrentUser
                        ? "border-2 border-choice-active-border bg-choice-active-bg"
                        : "border-border-subtle bg-canvas"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="num-tabular w-6 text-center text-[13px] font-extrabold text-ink-secondary">
                        #{idx + 1}
                      </span>
                      <Avatar name={entry.name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[13px] font-bold text-ink">{entry.name}</p>
                          {entry.isCurrentUser && <Badge variant="lime">You</Badge>}
                        </div>
                        <p className="num-tabular text-[11px] text-ink-secondary">
                          {entry.accuracy}% accuracy • {entry.avgTime || "7.2s"} avg
                        </p>
                      </div>
                    </div>

                    <span className="num-tabular shrink-0 text-[14px] font-extrabold text-ink">
                      {entry.score} pts
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Bottom Actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="outline"
                size="md"
                iconLeft={<ListChecks className="h-4 w-4" />}
                onClick={() => setReviewOpen(true)}
              >
                Review
              </Button>
              <Button
                variant="plum"
                size="md"
                iconLeft={<Home className="h-4 w-4" />}
                onClick={() => router.replace("/home")}
              >
                Done
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Review Answers Modal */}
      <Modal open={reviewOpen} onClose={() => setReviewOpen(false)} title="Answer Review">
        {result?.answers?.length ? (
          <div className="max-h-[60dvh] space-y-3 overflow-y-auto pr-1">
            {result.answers.map((item, i) => (
              <div
                key={item.questionId || i}
                className="rounded-2xl border border-border-subtle bg-canvas p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-ink-secondary">Question {i + 1}</span>
                  {item.isCorrect ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />+{item.earned} pts
                    </Badge>
                  ) : (
                    <Badge variant="error">
                      <XCircle className="h-3 w-3" />
                      Missed
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 text-[13px] font-bold">{item.prompt}</p>
                <p className="mt-1.5 text-[12px] text-state-success">
                  Correct: {item.options?.[item.correctIndex]}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-ink-secondary">
            Complete a live quiz session to inspect question-by-question answer breakdowns here.
          </p>
        )}
      </Modal>
    </MobileShell>
  );
}

function PodiumSlot({ place, entry, height, isFirst = false }) {
  if (!entry) return <div />;
  return (
    <div className="flex flex-col items-center">
      {isFirst && <Crown className="mb-1 h-5 w-5 text-[#F5820D]" />}
      <Avatar name={entry.name} size={isFirst ? "md" : "sm"} />
      <p className="mt-1.5 w-full truncate text-[12px] font-bold text-ink">
        {entry.name.split(" ")[0]}
      </p>
      <p className="num-tabular text-[11px] font-semibold text-ink-secondary">
        {entry.score} pts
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
        <span className="num-tabular text-[18px]">#{place}</span>
      </div>
    </div>
  );
}

/**
 * T4-06: Result & Leaderboard Screen (/results?code=123456)
 */
export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <MobileShell>
          <div className="space-y-3 p-4 safe-top">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        </MobileShell>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
