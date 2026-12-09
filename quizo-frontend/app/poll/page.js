"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BarChart3, CheckCircle2, Home, Radio, Users } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { OptionButton } from "@/components/OptionButton";
import { PollBar } from "@/components/PollBar";
import { ProgressBar } from "@/components/ProgressBar";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { sessionApi } from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

function LivePollContent({ code }) {
  const router = useRouter();
  const { toast } = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [qIndex, setQIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [votedIds, setVotedIds] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getSessionByCode(code)
      .then((data) => {
        if (!active) return;
        if (data.type === "poll") {
          setSession(data);
        } else {
          router.replace(`/lobby?code=${data.code}`);
        }
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, router]);

  // Real-time audience vote polling (in-flight guarded)
  const isPollLoaded = Boolean(session?.code);
  useEffect(() => {
    if (!code || !isPollLoaded) return;
    let active = true;
    let inFlight = false;
    const interval = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      sessionApi
        .getSessionByCode(code)
        .then((latest) => {
          if (active && latest?.type === "poll") {
            setSession(latest);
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
  }, [code, isPollLoaded]);

  const currentQuestion = session?.questions?.[qIndex];
  const totalQuestions = session?.questions?.length || 0;
  const userVotedOptionId = currentQuestion ? votedIds[currentQuestion.id] : null;
  const hasVoted = Boolean(userVotedOptionId);

  const { totalVotes, maxVotes } = useMemo(() => {
    if (!currentQuestion?.options) return { totalVotes: 0, maxVotes: 0 };
    const votes = currentQuestion.options.map((o) => o.votes || 0);
    return {
      totalVotes: votes.reduce((sum, v) => sum + v, 0),
      maxVotes: Math.max(0, ...votes),
    };
  }, [currentQuestion]);

  const handleCastVote = async () => {
    if (!currentQuestion || !selectedOptionId || hasVoted) return;
    setSubmitting(true);
    try {
      const updated = await sessionApi.votePoll({
        code: session.code,
        questionId: currentQuestion.id,
        optionId: selectedOptionId,
      });
      setSession(updated);
      setVotedIds((prev) => ({ ...prev, [currentQuestion.id]: selectedOptionId }));
      playSound("correct");
      triggerHaptic("success");
      toast({
        title: "Vote Recorded",
        description: "Live audience results updated.",
        variant: "success",
      });
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could not submit vote",
        description: err.message || "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    triggerHaptic("light");
    if (qIndex + 1 < totalQuestions) {
      setQIndex((idx) => idx + 1);
      setSelectedOptionId(null);
    } else {
      router.replace("/history");
    }
  };

  return (
    <MobileShell>
      <TopBar
        title={session?.title || "Live Poll"}
        subtitle={totalQuestions ? `Poll ${qIndex + 1} of ${totalQuestions}` : ""}
        onBack={() => router.push("/home")}
        rightSlot={
          <div className="flex items-center gap-2">
            <Badge variant="orange" dot>
              Live
            </Badge>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                router.push("/home");
              }}
              aria-label="Exit to Home"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface px-2.5 text-[12px] font-bold text-ink shadow-xs transition hover:bg-subtle active:scale-95"
            >
              <Home className="h-3.5 w-3.5 text-[#FF7A00]" />
              <span>Home</span>
            </button>
          </div>
        }
      />

      <div className="space-y-4 px-4 pb-10 pt-1">
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : !currentQuestion ? (
          <EmptyState
            icon={BarChart3}
            title="Live Poll Not Found"
            description="Create a poll or enter a valid 6-digit poll code on Home."
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            <div className="flex items-center justify-between text-[12px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 animate-pulse text-[#F5820D]" />
                Real-time audience pulse
              </span>
              <span className="num-tabular inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {totalVotes} votes
              </span>
            </div>
            <ProgressBar value={qIndex + 1} max={totalQuestions} tone="orange" />

            {/* Poll Prompt */}
            <Card tint="plum" padding="lg" className="animate-fade-up">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#FFB866]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFB866]">
                  Audience Poll
                </span>
              </div>
              <h2 className="mt-2.5 text-[19px] font-extrabold leading-snug text-white">
                {currentQuestion.prompt}
              </h2>
              {currentQuestion.imageUrl && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-white/15 bg-white/95 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.imageUrl}
                    alt="Poll question illustration"
                    className="mx-auto max-h-52 w-full rounded-xl object-contain"
                  />
                </div>
              )}
            </Card>

            {/* Voting State vs Live Animated Results */}
            {!hasVoted ? (
              <div className="space-y-3">
                <p className="text-[13px] font-semibold text-ink-secondary">
                  Choose an option to cast your vote:
                </p>
                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt, idx) => (
                    <OptionButton
                      key={opt.id}
                      index={idx}
                      label={opt.label}
                      state={selectedOptionId === opt.id ? "selected" : "idle"}
                      onClick={() => setSelectedOptionId(opt.id)}
                    />
                  ))}
                </div>

                <div className="pt-2">
                  <Button
                    variant="lime"
                    size="lg"
                    fullWidth
                    disabled={!selectedOptionId}
                    loading={submitting}
                    iconLeft={<CheckCircle2 className="h-5 w-5" />}
                    onClick={handleCastVote}
                  >
                    Submit Vote
                  </Button>
                </div>
              </div>
            ) : (
              <div className="animate-fade-up space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-bold">Live Vote Distribution</h3>
                  <Badge variant="success">Vote Counted</Badge>
                </div>

                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt) => (
                    <PollBar
                      key={opt.id}
                      label={opt.label}
                      votes={opt.votes}
                      totalVotes={totalVotes}
                      isUserChoice={userVotedOptionId === opt.id}
                      isLeading={maxVotes > 0 && opt.votes === maxVotes}
                    />
                  ))}
                </div>

                <div className="space-y-2.5 pt-2">
                  <Button
                    variant="plum"
                    size="lg"
                    fullWidth
                    iconRight={<ArrowRight className="h-5 w-5" />}
                    onClick={handleNext}
                  >
                    {qIndex + 1 < totalQuestions ? "Next Poll Question" : "Done — View History"}
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    fullWidth
                    iconLeft={<Home className="h-4 w-4 text-[#FF7A00]" />}
                    onClick={() => router.push("/home")}
                  >
                    Exit to Home
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </MobileShell>
  );
}

function LivePollRouter() {
  const searchParams = useSearchParams();
  const code = (searchParams.get("code") || "").replace(/\D/g, "");
  return <LivePollContent key={code} code={code} />;
}

/**
 * T4-05: Live Poll Screen (/poll?code=123456)
 */
export default function LivePollPage() {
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
      <LivePollRouter />
    </Suspense>
  );
}
