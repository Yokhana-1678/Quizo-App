"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock, Home, Users } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { QrCodeCard } from "@/components/QrCodeCard";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { sessionApi } from "@/lib/api";
import { resetQuizAttempt } from "@/lib/quizAttempt";
import { triggerHaptic } from "@/lib/device";

function WaitingLobbyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [notFoundError, setNotFoundError] = useState(
    code ? "" : "No session code provided. Create a session or enter a 6-digit code on Home."
  );
  const [isReady, setIsReady] = useState(true);

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getSessionByCode(code)
      .then((data) => {
        if (active) {
          setSession(data);
          setNotFoundError("");
        }
      })
      .catch((err) => {
        if (active) {
          setSession(null);
          setNotFoundError(err.message || "Session room not found.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const handleStart = () => {
    if (!session) return;
    triggerHaptic("medium");
    if (session.type === "poll") {
      router.push(`/poll?code=${session.code}`);
    } else {
      resetQuizAttempt(session.code);
      router.push(`/quiz?code=${session.code}&q=1`);
    }
  };

  return (
    <MobileShell>
      <TopBar
        title="Waiting Lobby"
        onBack={() => router.push("/home")}
        rightSlot={
          <div className="flex items-center gap-2">
            {session && (
              <Badge variant={session.type === "poll" ? "orange" : "navy"}>
                {session.type === "poll" ? "Live Poll" : "Live Quiz"}
              </Badge>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                router.push("/home");
              }}
              aria-label="Go to Home"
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
        ) : !session ? (
          <EmptyState
            icon={Users}
            title="Room Not Found"
            description={notFoundError || "Enter a valid 6-digit session code on Home or create a new session."}
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            {/* Session Summary Banner (Deep Midnight Navy) */}
            <Card tint="navy" padding="lg" className="animate-fade-up">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 flex-1 text-[21px] font-extrabold leading-snug tracking-[-0.02em] text-white">
                  {session.title}
                </h2>
                <span className="num-tabular inline-flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-2.5 py-1 text-[12px] font-semibold text-white/90">
                  <Clock className="h-3.5 w-3.5" />
                  {session.timerSeconds || 30}s / q
                </span>
              </div>

              <p className="mt-1.5 text-[13px] text-white/80">
                Hosted by <strong className="text-white">{session.hostName}</strong> •{" "}
                {session.questions?.length || 0}{" "}
                {session.questions?.length === 1 ? "question" : "questions"}
              </p>
            </Card>

            {/* 6-Digit Code + Scannable QR + Copy/Share */}
            <QrCodeCard code={session.code} title={session.title} />

            {/* Ready Status Toggle */}
            <Card className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isReady
                      ? "bg-state-success-bg text-state-success"
                      : "bg-subtle text-ink-muted"
                  }`}
                >
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[14px] font-bold">Your Lobby Status</p>
                  <p className="text-[12px] text-ink-secondary">
                    {isReady ? "Marked as Ready to play" : "Tap to signal you are ready"}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={isReady ? "success" : "outline"}
                onClick={() => setIsReady((r) => !r)}
              >
                {isReady ? "Ready" : "Mark Ready"}
              </Button>
            </Card>

            {/* Joined Participants List */}
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-ink-secondary" />
                  <h3 className="text-[15px] font-bold">Participants</h3>
                </div>
                <Badge variant="navy" className="num-tabular">
                  {session.participantCount || session.participants?.length || 1} Joined
                </Badge>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {(session.participants || []).slice(0, 8).map((person, idx) => {
                  const personReady = idx === 0 && !person.isHost ? isReady : person.ready;
                  return (
                    <div
                      key={person.id}
                      className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-canvas p-2"
                    >
                      <Avatar name={person.name} size="sm" online={personReady} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-bold text-ink">{person.name}</p>
                        <p className="text-[11px] text-ink-secondary">
                          {person.isHost ? "Host" : personReady ? "Ready" : "Waiting..."}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Start Session CTA */}
            <div className="pt-1">
              <Button
                variant="plum"
                size="lg"
                fullWidth
                iconRight={<ArrowRight className="h-5 w-5" />}
                onClick={handleStart}
              >
                {session.type === "poll" ? "Open Live Poll" : "Start Quiz Session"}
              </Button>
            </div>
          </>
        )}
      </div>
    </MobileShell>
  );
}

/**
 * T4-03: Waiting Lobby Screen (/lobby?code=123456)
 */
export default function LobbyPage() {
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
      <WaitingLobbyContent />
    </Suspense>
  );
}
