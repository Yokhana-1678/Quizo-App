"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Flame,
  Home,
  ListChecks,
  Loader2,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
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

function ResultsContent({ code, hostParam }) {
  const router = useRouter();

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [reviewOpen, setReviewOpen] = useState(false);

  const myParticipantId = useMemo(
    () => (code ? sessionApi.getJoinedParticipant(code)?.id || "" : ""),
    [code]
  );

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getLastResult(code, myParticipantId)
      .then((data) => {
        if (!active) return;
        setResult(data);
        if ((data?.leaderboard || []).length > 0) {
          playSound("complete");
          triggerHaptic("success");
        }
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
  }, [code, myParticipantId]);

  const isHostView = useMemo(
    () => hostParam || sessionApi.isCurrentUserHost(result),
    [hostParam, result]
  );

  const isLiveQuiz = result?.sessionStatus === "started";

  // Keep leaderboard refreshing live while the session is still running
  useEffect(() => {
    if (!code || !isLiveQuiz) return;
    let active = true;
    let inFlight = false;
    const interval = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      sessionApi
        .getLastResult(code, myParticipantId)
        .then((fresh) => {
          if (active && fresh) {
            setResult((prev) => ({
              ...fresh,
              answers:
                prev?.answers?.length && !isHostView ? prev.answers : fresh.answers || [],
            }));
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    }, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [code, isLiveQuiz, myParticipantId, isHostView]);

  const board = useMemo(() => {
    const raw = result?.leaderboard || [];
    return raw.map((entry) => ({
      ...entry,
      isCurrentUser:
        Boolean(entry?.isCurrentUser) ||
        Boolean(myParticipantId && entry?.id && entry.id === myParticipantId),
    }));
  }, [result, myParticipantId]);
  const top1 = board[0];
  const top2 = board[1];
  const top3 = board[2];
  const topScore = top1?.score ?? 0;

  return (
    <MobileShell>
      <ConfettiBurst active={!loading && Boolean(result) && board.length > 0} />
      <TopBar
        title={isHostView ? "Host Leaderboard Review" : "Result & Leaderboard"}
        onBack={() => router.push(isHostView && code ? `/lobby?code=${code}` : "/home")}
        rightSlot={
          result &&
          (isHostView ? (
            <Badge variant={isLiveQuiz ? "success" : "navy"}>
              {isLiveQuiz ? "Live" : "Host"}
            </Badge>
          ) : (
            <Badge variant="lime" className="num-tabular">
              #{result.rank}
            </Badge>
          ))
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
            description="Complete a quiz session to view scores and leaderboard rankings here."
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            {/* Hero Summary Card: Host Overview vs Participant Personal Score */}
            <Card tint="navy" padding="lg" className="animate-fade-up">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF8A00]/20 px-2.5 py-1 text-[11px] font-bold text-[#FFB866]">
                  {isHostView ? (
                    <>
                      <Crown className="h-3 w-3" />
                      {isLiveQuiz ? "Live Leaderboard" : "Session Summary"}
                    </>
                  ) : (
                    "Session Complete"
                  )}
                </span>
                <span className="num-tabular text-[12px] font-semibold text-white/80">
                  Room {result.code}
                </span>
              </div>

              <h2 className="mt-2.5 text-[18px] font-extrabold text-white">{result.title}</h2>

              {isHostView ? (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
                  <div>
                    <p className="num-tabular text-[22px] font-extrabold text-white">
                      {result.joinedPlayersCount ?? board.length}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Joined</p>
                  </div>
                  <div className="border-x border-white/15">
                    <p className="num-tabular text-[22px] font-extrabold text-[#4ADE80]">
                      {board.length}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Submitted</p>
                  </div>
                  <div>
                    <p className="num-tabular text-[22px] font-extrabold text-[#FFB866]">
                      {topScore}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Top Pts</p>
                  </div>
                </div>
              ) : (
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
              )}
            </Card>

            {/* Top 3 Podium Reveal */}
            {board.length > 0 ? (
              <>
                <Card padding="md" className="animate-fade-up">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-[16px] font-bold">
                      <Trophy className="h-4 w-4 text-[#F5820D]" />
                      Top 3 Podium
                    </h3>
                    <span className="num-tabular text-[12px] font-semibold text-ink-secondary">
                      {board.length} {board.length === 1 ? "player" : "players"}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 items-end gap-2 pt-3 text-center">
                    <PodiumSlot place={2} entry={top2} height="h-20" />
                    <PodiumSlot place={1} entry={top1} height="h-26" isFirst />
                    <PodiumSlot place={3} entry={top3} height="h-16" />
                  </div>
                </Card>

                {/* Full Participant Rank List */}
                <Card padding="md">
                  <h3 className="mb-3 text-[15px] font-bold">Full Rankings</h3>
                  <div className="space-y-2">
                    {board.map((entry, idx) => (
                      <div
                        key={entry.id || `${entry.name}-${idx}`}
                        className={`flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 ${
                          !isHostView && entry.isCurrentUser
                            ? "border-2 border-choice-active-border bg-choice-active-bg"
                            : "border border-border-subtle bg-canvas"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="num-tabular w-6 text-center text-[13px] font-extrabold text-ink-secondary">
                            #{idx + 1}
                          </span>
                          <Avatar name={entry.name} src={entry.avatarUrl || ""} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-[13px] font-bold text-ink">{entry.name}</p>
                              {!isHostView && entry.isCurrentUser && <Badge variant="lime">You</Badge>}
                            </div>
                            <p className="num-tabular truncate text-[11px] text-ink-secondary">
                              {[
                                entry.rollNo || "",
                                `${entry.accuracy ?? 0}% accuracy`,
                                entry.avgTime ? `${entry.avgTime} avg` : "",
                              ]
                                .filter(Boolean)
                                .join(" • ")}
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
              </>
            ) : (
              <Card padding="lg" className="text-center">
                <div className="flex flex-col items-center gap-2 py-4">
                  {isLiveQuiz ? (
                    <Loader2 className="h-7 w-7 animate-spin text-[#FF7A00]" />
                  ) : (
                    <Trophy className="h-7 w-7 text-ink-muted" />
                  )}
                  <h3 className="text-[16px] font-extrabold text-ink">
                    {isLiveQuiz ? "Waiting for Participants to Submit" : "No Submissions Yet"}
                  </h3>
                  <p className="max-w-72 text-[13px] text-ink-secondary">
                    {isLiveQuiz
                      ? "This leaderboard updates automatically as soon as participants complete the quiz."
                      : "No participant scores were submitted for this session yet."}
                  </p>
                </div>
              </Card>
            )}

            {/* Bottom Actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {isHostView ? (
                <Button
                  variant="outline"
                  size="md"
                  iconLeft={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => router.push(`/lobby?code=${result.code}`)}
                >
                  Host Lobby
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="md"
                  iconLeft={<ListChecks className="h-4 w-4" />}
                  onClick={() => setReviewOpen(true)}
                >
                  Review
                </Button>
              )}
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

      {/* Review Answers Modal (Participants only) */}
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
      <Avatar name={entry.name} src={entry.avatarUrl || ""} size={isFirst ? "md" : "sm"} />
      <p className="mt-1.5 w-full truncate text-[12px] font-bold text-ink">
        {String(entry.name || "Player").split(" ")[0]}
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

function ResultsRouter() {
  const searchParams = useSearchParams();
  const code = (searchParams.get("code") || "").replace(/\D/g, "");
  const hostParam = searchParams.get("host") === "1";
  return <ResultsContent key={`${code}-${hostParam ? "h" : "p"}`} code={code} hostParam={hostParam} />;
}

/**
 * T4-06: Result & Leaderboard Screen (/results?code=123456)
 */
export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <MobileShell>
          <div className="space-y-3 px-4 pb-4 safe-top">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        </MobileShell>
      }
    >
      <ResultsRouter />
    </Suspense>
  );
}
