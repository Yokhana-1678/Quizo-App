"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Home,
  Loader2,
  Radio,
  StopCircle,
  Trophy,
  Users,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { QrCodeCard } from "@/components/QrCodeCard";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";
import { sessionApi, userApi } from "@/lib/api";
import { resetQuizAttempt } from "@/lib/quizAttempt";
import { playSound, triggerHaptic } from "@/lib/device";

const LOBBY_POLL_MS = 2500;

function WaitingLobbyContent({ code }) {
  const router = useRouter();
  const { toast } = useToast();
  const { profile: firebaseProfile } = useFirebaseAuth();

  const [session, setSession] = useState(null);
  const [loadedUser, setLoadedUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [notFoundError, setNotFoundError] = useState(
    code ? "" : "No session code provided. Create a session or enter a 6-digit code on Home."
  );
  const [isReady, setIsReady] = useState(true);
  const [togglingReady, setTogglingReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);

  const autoJoinedRef = useRef(false);
  const autoEnteredQuizRef = useRef(false);

  const currentUser = useMemo(() => {
    if (firebaseProfile?.uid && (!loadedUser || !loadedUser.email)) {
      return { ...(loadedUser || {}), ...firebaseProfile };
    }
    return loadedUser;
  }, [loadedUser, firebaseProfile]);

  const isHost = useMemo(
    () => sessionApi.isCurrentUserHost(session, currentUser),
    [session, currentUser]
  );

  // Initial load: fetch profile + session room
  useEffect(() => {
    if (!code) return;
    let active = true;

    Promise.all([
      userApi.getProfile().catch(() => null),
      sessionApi.getSessionByCode(code),
    ])
      .then(async ([profile, room]) => {
        if (!active) return;
        setLoadedUser(profile);
        setSession(room);
        setNotFoundError("");

        // Ensure any non-host who opened the lobby directly (e.g. from Active Sessions)
        // is registered in the live participants roster so both host and participants see them.
        const hostCheck = sessionApi.isCurrentUserHost(room, profile);
        const alreadyJoinedOnDevice = Boolean(sessionApi.getJoinedParticipant(code)?.id);
        const alreadyInRoster = (room.participants || []).some(
          (p) =>
            (profile?.id && p?.id === profile.id) ||
            (profile?.email &&
              p?.email &&
              p.email.toLowerCase() === profile.email.toLowerCase())
        );

        if (!hostCheck && !alreadyJoinedOnDevice && !alreadyInRoster && !autoJoinedRef.current) {
          autoJoinedRef.current = true;
          try {
            const joined = await sessionApi.joinSession({
              code,
              name: profile?.name || "Participant",
              rollNo: profile?.rollNo || "",
            });
            if (active && joined) {
              setSession(joined);
            }
          } catch {
            // Keep current room view if auto-join fails transiently
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setSession(null);
        setNotFoundError(err.message || "Session room not found.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  const hasSession = Boolean(session);

  const hasAlreadySubmitted = useCallback(
    (room, user) => {
      const joinedId = sessionApi.getJoinedParticipant(code)?.id || "";
      const uid = user?.id || "";
      return (room?.leaderboard || []).some(
        (entry) =>
          (joinedId && entry?.id === joinedId) || (uid && entry?.id === uid)
      );
    },
    [code]
  );

  // Live polling: keeps all joined participants AND live leaderboard synced for BOTH host and participants,
  // and automatically moves waiting participants into the quiz the moment the host starts it.
  useEffect(() => {
    if (!code || !hasSession) return;
    let active = true;
    let inFlight = false;

    const pollLobby = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const latest = await sessionApi.getSessionByCode(code);
        if (!active || !latest) return;
        setSession(latest);

        const latestIsHost = sessionApi.isCurrentUserHost(latest, currentUser);
        const alreadySubmitted = hasAlreadySubmitted(latest, currentUser);
        if (
          !latestIsHost &&
          !alreadySubmitted &&
          latest.type === "quiz" &&
          latest.status === "started" &&
          !autoEnteredQuizRef.current
        ) {
          autoEnteredQuizRef.current = true;
          playSound("correct");
          triggerHaptic("success");
          toast({
            title: "Quiz Started!",
            description: `${latest.hostName} started the quiz. Entering now...`,
            variant: "success",
          });
          resetQuizAttempt(latest.code);
          router.replace(`/quiz?code=${latest.code}&q=1`);
        }
      } catch {
        // Ignore transient offline polls
      } finally {
        inFlight = false;
      }
    };

    const interval = setInterval(pollLobby, LOBBY_POLL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [code, hasSession, currentUser, hasAlreadySubmitted, router, toast]);

  // Immediate auto-entry if a participant loads the lobby after the host already started the quiz
  useEffect(() => {
    if (!session || isHost || session.type !== "quiz") return;
    if (hasAlreadySubmitted(session, currentUser)) return;
    if (session.status === "started" && !autoEnteredQuizRef.current) {
      autoEnteredQuizRef.current = true;
      resetQuizAttempt(session.code);
      toast({
        title: "Quiz Is Live!",
        description: `${session.hostName} has started the quiz. Entering now...`,
        variant: "success",
      });
      router.replace(`/quiz?code=${session.code}&q=1`);
    }
  }, [session, isHost, currentUser, hasAlreadySubmitted, router, toast]);

  const handleToggleReady = async () => {
    if (!session || togglingReady) return;
    const nextReady = !isReady;
    setIsReady(nextReady);
    setTogglingReady(true);
    triggerHaptic("light");
    try {
      const updated = await sessionApi.setParticipantReady({
        code: session.code,
        ready: nextReady,
      });
      if (updated) {
        setSession(updated);
      }
    } finally {
      setTogglingReady(false);
    }
  };

  const handleHostStart = async () => {
    if (!session || starting) return;
    triggerHaptic("medium");

    if (session.type === "poll") {
      router.push(`/poll?code=${session.code}`);
      return;
    }

    if (!isHost) {
      toast({
        title: "Waiting for Host",
        description: `Only ${session.hostName} can start this quiz session.`,
        variant: "info",
      });
      return;
    }

    setStarting(true);
    try {
      const started = await sessionApi.startSession(session.code);
      setSession(started);
      playSound("correct");
      triggerHaptic("success");
      toast({
        title: "Quiz Session Started!",
        description: "Participants are entering now. Watch the live leaderboard update below.",
        variant: "success",
      });
      // Host stays in the Host Control & Live Leaderboard dashboard (does NOT attend the quiz)
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could Not Start Quiz",
        description: err.message || "Only the host can start this quiz session.",
        variant: "error",
      });
    } finally {
      setStarting(false);
    }
  };

  const handleHostEndSession = async () => {
    if (!session || ending || !isHost) return;
    setEnding(true);
    triggerHaptic("medium");
    try {
      const finished = await sessionApi.endSession(session.code);
      setSession(finished);
      playSound("complete");
      triggerHaptic("success");
      toast({
        title: "Quiz Session Ended",
        description: "Final leaderboard is ready to review.",
        variant: "success",
      });
    } catch (err) {
      triggerHaptic("error");
      toast({
        title: "Could Not End Quiz",
        description: err.message || "Please try again.",
        variant: "error",
      });
    } finally {
      setEnding(false);
    }
  };

  const handleParticipantEnterStartedQuiz = () => {
    if (!session) return;
    triggerHaptic("medium");
    if (session.type === "poll") {
      router.push(`/poll?code=${session.code}`);
      return;
    }
    resetQuizAttempt(session.code);
    router.push(`/quiz?code=${session.code}&q=1`);
  };

  const sortedParticipants = useMemo(() => {
    const list = Array.isArray(session?.participants) ? [...session.participants] : [];
    list.sort((a, b) => Number(Boolean(b?.isHost)) - Number(Boolean(a?.isHost)));
    return list;
  }, [session]);

  const playerParticipants = useMemo(
    () => sortedParticipants.filter((p) => !p?.isHost),
    [sortedParticipants]
  );

  const liveLeaderboard = useMemo(() => {
    const board = Array.isArray(session?.leaderboard) ? [...session.leaderboard] : [];
    board.sort((a, b) => (Number(b.score || 0) - Number(a.score || 0)) || (Number(b.accuracy || 0) - Number(a.accuracy || 0)));
    return board;
  }, [session]);

  const scoreByParticipant = useMemo(() => {
    const map = new Map();
    for (const row of liveLeaderboard) {
      if (row?.id) map.set(row.id, row);
      if (row?.name) map.set(String(row.name).toLowerCase(), row);
    }
    return map;
  }, [liveLeaderboard]);

  const joinedParticipant = code ? sessionApi.getJoinedParticipant(code) : null;
  const isWaitingForHost = session?.type === "quiz" && session?.status === "waiting";
  const isQuizStarted = session?.type === "quiz" && session?.status === "started";
  const isQuizFinished = session?.type === "quiz" && session?.status === "finished";
  const isHostLiveDashboard = isHost && session?.type === "quiz" && !isWaitingForHost;

  const topTitle = isHostLiveDashboard
    ? isQuizFinished
      ? "Host Summary & Leaderboard"
      : "Host Live Dashboard"
    : "Waiting Lobby";

  return (
    <MobileShell>
      <TopBar
        title={topTitle}
        onBack={() => router.push("/home")}
        rightSlot={
          <div className="flex items-center gap-2">
            {session && (
              <Badge variant={session.type === "poll" ? "orange" : isQuizStarted ? "success" : "navy"}>
                {session.type === "poll"
                  ? "Live Poll"
                  : isQuizFinished
                    ? "Ended"
                    : isQuizStarted
                      ? "Quiz Live"
                      : "Waiting"}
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
            description={
              notFoundError || "Enter a valid 6-digit session code on Home or create a new session."
            }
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

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] text-white/80">
                  Hosted by <strong className="text-white">{session.hostName}</strong> •{" "}
                  {session.questions?.length || 0}{" "}
                  {session.questions?.length === 1 ? "question" : "questions"}
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {isHost ? (
                    <>
                      <Crown className="h-3 w-3 text-[#FFB800]" />
                      You are Host
                    </>
                  ) : (
                    <>
                      <Radio className="h-3 w-3 animate-pulse text-[#FF9436]" />
                      Participant
                    </>
                  )}
                </span>
              </div>

              {/* Host Live Stats Strip once quiz has started */}
              {isHostLiveDashboard && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
                  <div>
                    <p className="num-tabular text-[20px] font-extrabold text-white">
                      {playerParticipants.length}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Players</p>
                  </div>
                  <div className="border-x border-white/15">
                    <p className="num-tabular text-[20px] font-extrabold text-[#4ADE80]">
                      {liveLeaderboard.length}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Submitted</p>
                  </div>
                  <div>
                    <p className="num-tabular text-[20px] font-extrabold text-[#FFB866]">
                      {liveLeaderboard[0]?.score ?? 0}
                    </p>
                    <p className="text-[11px] font-medium text-white/75">Top Score</p>
                  </div>
                </div>
              )}
            </Card>

            {/* HOST LIVE LEADERBOARD (shown automatically once Host starts the quiz!) */}
            {isHostLiveDashboard && (
              <Card padding="md" className="animate-fade-up">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4.5 w-4.5 text-[#FF7A00]" />
                    <h3 className="text-[16px] font-extrabold text-ink">Live Leaderboard</h3>
                  </div>
                  {isQuizStarted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-state-success-bg px-2.5 py-0.5 text-[11px] font-bold text-state-success">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-state-success" />
                      Updating Live
                    </span>
                  ) : (
                    <Badge variant="navy">Final</Badge>
                  )}
                </div>

                {liveLeaderboard.length === 0 ? (
                  <div className="mt-3 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-subtle bg-canvas px-4 py-6 text-center">
                    {isQuizStarted ? (
                      <Loader2 className="h-6 w-6 animate-spin text-[#FF7A00]" />
                    ) : (
                      <Trophy className="h-6 w-6 text-ink-muted" />
                    )}
                    <p className="text-[14px] font-bold text-ink">
                      {isQuizStarted
                        ? "Participants are answering now..."
                        : "No participant submissions yet"}
                    </p>
                    <p className="max-w-72 text-[12px] text-ink-secondary">
                      Scores and rankings will appear here automatically as each participant finishes the quiz.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {liveLeaderboard.map((entry, idx) => (
                      <div
                        key={entry.id || `${entry.name}-${idx}`}
                        className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 ${
                          idx === 0
                            ? "border-[#FED7AA] bg-[#FFF7ED] dark:border-[#FF7A00]/40 dark:bg-[#261B12]"
                            : "border-border-subtle bg-canvas"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`num-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold ${
                              idx === 0
                                ? "bg-[#FF7A00] text-white"
                                : idx === 1
                                  ? "bg-[#DCE8FF] text-[#0B2252]"
                                  : idx === 2
                                    ? "bg-[#FEF3C7] text-[#92400E]"
                                    : "bg-subtle text-ink-secondary"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <Avatar name={entry.name} src={entry.avatarUrl || ""} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-bold text-ink">{entry.name}</p>
                            <p className="num-tabular truncate text-[11px] text-ink-secondary">
                              {[
                                entry.rollNo || "",
                                `${entry.accuracy ?? 0}% accuracy`,
                                entry.streak ? `${entry.streak}x streak` : "",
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
                )}
              </Card>
            )}

            {/* 6-Digit Code + Scannable QR + Copy/Share */}
            {!isQuizFinished && <QrCodeCard code={session.code} title={session.title} />}

            {/* Ready Status Toggle (Participants ONLY — Hosts manage the quiz, they don't play!) */}
            {!isHost && isWaitingForHost && (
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
                  disabled={togglingReady}
                  onClick={handleToggleReady}
                >
                  {isReady ? "Ready" : "Mark Ready"}
                </Button>
              </Card>
            )}

            {/* All Joined Participants List (Live-Synced for Host & Participants) */}
            <Card>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-ink-secondary" />
                  <h3 className="text-[15px] font-bold">Participants</h3>
                  {!isQuizFinished && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-state-success-bg px-2 py-0.5 text-[10.5px] font-bold text-state-success">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-state-success" />
                      Live
                    </span>
                  )}
                </div>
                <Badge variant="navy" className="num-tabular">
                  {playerParticipants.length}{" "}
                  {playerParticipants.length === 1 ? "Player" : "Players"} Joined
                </Badge>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {sortedParticipants.map((person) => {
                  const isSelf =
                    (currentUser?.id && person.id === currentUser.id) ||
                    (joinedParticipant?.id && person.id === joinedParticipant.id);
                  const personReady = isSelf && !person.isHost ? isReady : person.ready !== false;
                  const submittedEntry =
                    !person.isHost
                      ? scoreByParticipant.get(person.id) ||
                        scoreByParticipant.get(String(person.name || "").toLowerCase())
                      : null;

                  let statusText = "Host";
                  if (!person.isHost) {
                    if (submittedEntry) {
                      statusText = `Done • ${submittedEntry.score} pts`;
                    } else if (isQuizStarted) {
                      statusText = "Playing...";
                    } else if (isQuizFinished) {
                      statusText = "Did not submit";
                    } else {
                      statusText = person.rollNo
                        ? `${person.rollNo} • ${personReady ? "Ready" : "Waiting"}`
                        : personReady
                          ? "Ready"
                          : "Waiting...";
                    }
                  }

                  return (
                    <div
                      key={person.id || `${person.name}-${person.isHost ? "h" : "p"}`}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 ${
                        person.isHost
                          ? "border-[#CBD9F2] bg-[#F4F8FF] dark:border-[#3B82F6]/35 dark:bg-[#17233B]"
                          : submittedEntry
                            ? "border-[#BBF7D0] bg-[#F0FDF4] dark:border-[#22C55E]/35 dark:bg-[#13241C]"
                            : "border-border-subtle bg-canvas"
                      }`}
                    >
                      <Avatar
                        name={person.name}
                        src={person.avatarUrl || ""}
                        size="sm"
                        online={Boolean(submittedEntry) || personReady}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-bold text-ink">
                          {person.name}
                          {isSelf ? " (You)" : ""}
                        </p>
                        <p
                          className={`truncate text-[11px] ${
                            submittedEntry
                              ? "font-semibold text-state-success"
                              : "text-ink-secondary"
                          }`}
                        >
                          {statusText}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {playerParticipants.length === 0 && (
                <p className="mt-3 text-center text-[12px] text-ink-secondary">
                  Share the 6-digit code or QR above so participants can join this session.
                </p>
              )}
            </Card>

            {/* Bottom Action Area: Host Controls vs Participant Waiting/Join State */}
            <div className="pt-1">
              {session.type === "poll" ? (
                <Button
                  variant="plum"
                  size="lg"
                  fullWidth
                  iconRight={<ArrowRight className="h-5 w-5" />}
                  onClick={handleParticipantEnterStartedQuiz}
                >
                  Open Live Poll
                </Button>
              ) : isHost ? (
                isWaitingForHost ? (
                  <div className="space-y-2">
                    <Button
                      variant="plum"
                      size="lg"
                      fullWidth
                      loading={starting}
                      iconRight={!starting ? <ArrowRight className="h-5 w-5" /> : null}
                      onClick={handleHostStart}
                    >
                      Start Quiz Session
                    </Button>
                    <p className="text-center text-[12px] font-medium text-ink-secondary">
                      Participants will automatically enter the quiz when you start. You&apos;ll stay here to monitor live scores &amp; leaderboards.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <Button
                      variant="plum"
                      size="lg"
                      fullWidth
                      iconLeft={<Trophy className="h-5 w-5" />}
                      iconRight={<ArrowRight className="h-5 w-5" />}
                      onClick={() => {
                        triggerHaptic("light");
                        router.push(`/results?code=${session.code}&host=1`);
                      }}
                    >
                      Review Full Leaderboard
                    </Button>

                    {isQuizStarted && (
                      <Button
                        variant="outline"
                        size="md"
                        fullWidth
                        loading={ending}
                        iconLeft={!ending ? <StopCircle className="h-4.5 w-4.5 text-[#E5484D]" /> : null}
                        onClick={handleHostEndSession}
                      >
                        End Quiz Session
                      </Button>
                    )}
                  </div>
                )
              ) : isWaitingForHost ? (
                <Card tint="lime" padding="md" className="text-center">
                  <div className="flex flex-col items-center gap-2 py-1">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF7A00]/15 text-[#FF7A00]">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                    <p className="text-[15px] font-extrabold text-ink">
                      Waiting for Host to Start Quiz
                    </p>
                    <p className="max-w-72 text-[12.5px] leading-relaxed text-ink-secondary">
                      Only <strong className="text-ink">{session.hostName}</strong> can start this
                      quiz. Stay here — you&apos;ll join the quiz automatically as soon as it starts.
                    </p>
                  </div>
                </Card>
              ) : isQuizFinished ? (
                <Button
                  variant="plum"
                  size="lg"
                  fullWidth
                  iconLeft={<Trophy className="h-5 w-5" />}
                  iconRight={<ArrowRight className="h-5 w-5" />}
                  onClick={() => router.push(`/results?code=${session.code}`)}
                >
                  View Final Leaderboard
                </Button>
              ) : (
                <Button
                  variant="plum"
                  size="lg"
                  fullWidth
                  iconRight={<ArrowRight className="h-5 w-5" />}
                  onClick={handleParticipantEnterStartedQuiz}
                >
                  Join Live Quiz
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </MobileShell>
  );
}

function LobbyRouter() {
  const searchParams = useSearchParams();
  const code = (searchParams.get("code") || "").replace(/\D/g, "");
  return <WaitingLobbyContent key={code} code={code} />;
}

/**
 * T4-03: Waiting Lobby & Host Live Control Screen (/lobby?code=123456)
 */
export default function LobbyPage() {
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
      <LobbyRouter />
    </Suspense>
  );
}
