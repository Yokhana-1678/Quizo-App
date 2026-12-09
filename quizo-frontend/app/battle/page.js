"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flame,
  Loader2,
  Play,
  Plus,
  Radio,
  Share2,
  Swords,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { Avatar } from "@/components/Avatar";
import { CodeInput } from "@/components/CodeInput";
import { OptionButton } from "@/components/OptionButton";
import { QrCodeCard } from "@/components/QrCodeCard";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import {
  battleApi,
  bookmarkApi,
  dailyChallengeApi,
  sessionApi,
  userApi,
} from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

function makeCustomBattleQ(idx = 1) {
  return {
    id: `bq_${Date.now()}_${idx}`,
    prompt: "",
    timer: 25,
    options: ["", "", "", ""],
    correctIndex: 0,
  };
}

function QuizBattleContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const urlCode = (searchParams.get("code") || "").replace(/\D/g, "");

  const [tab, setTab] = useState("create"); // "create" | "join"
  const [user, setUser] = useState(null);
  const [myQuizzes, setMyQuizzes] = useState([]);
  const [openBattles, setOpenBattles] = useState([]);
  const [loadingHub, setLoadingHub] = useState(true);

  // Create Battle form
  const [battleTitle, setBattleTitle] = useState("");
  const [hostName, setHostName] = useState("");
  const [questionSource, setQuestionSource] = useState("daily"); // "quiz" | "daily" | "custom"
  const [selectedQuizCode, setSelectedQuizCode] = useState("");
  const [customQuestions, setCustomQuestions] = useState(() => [makeCustomBattleQ(1)]);
  const [creating, setCreating] = useState(false);

  // Join Battle form
  const [joinCode, setJoinCode] = useState(urlCode);
  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);

  // Active Battle state
  const [activeBattle, setActiveBattle] = useState(null);
  const [playerId, setPlayerId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [qIndex, setQIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(25);
  const [savedPrompts, setSavedPrompts] = useState({});
  const [starting, setStarting] = useState(false);

  // Initial Hub Load
  useEffect(() => {
    let active = true;
    Promise.all([
      userApi.getProfile().catch(() => null),
      sessionApi.getActiveSessions().catch(() => []),
      battleApi.list().catch(() => []),
    ])
      .then(([profile, sessions, battles]) => {
        if (!active) return;
        setUser(profile);
        const defaultName = profile?.name || "";
        setHostName(defaultName);
        setJoinName(defaultName);

        const quizList = (Array.isArray(sessions) ? sessions : []).filter(
          (s) => s.type === "quiz" && s.questions?.length > 0
        );
        setMyQuizzes(quizList);
        if (quizList.length > 0) {
          setQuestionSource("quiz");
          setSelectedQuizCode(quizList[0].code);
        }
        setOpenBattles(Array.isArray(battles) ? battles : []);

        if (urlCode) {
          setTab("join");
          setJoinCode(urlCode);
        }
      })
      .finally(() => {
        if (active) setLoadingHub(false);
      });
    return () => {
      active = false;
    };
  }, [urlCode]);

  // Real-time polling when inside a Battle Room (stops automatically once finished)
  const battleCode = activeBattle?.code || "";
  const battleStatus = activeBattle?.status || "";
  useEffect(() => {
    if (!battleCode || battleStatus === "finished") return;
    let active = true;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const latest = await battleApi.getByCode(battleCode);
        if (active) setActiveBattle(latest);
      } catch {
        // Ignore transient network poll error
      } finally {
        inFlight = false;
      }
    };
    const interval = setInterval(poll, 1500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [battleCode, battleStatus]);

  const currentQuestion = activeBattle?.questions?.[qIndex] || null;
  const myPlayerRecord = (activeBattle?.players || []).find(
    (p) => (playerId && p.id === playerId) || (playerName && p.name === playerName)
  );
  const isBattleHost = Boolean(
    activeBattle?.hostId &&
      ((playerId && activeBattle.hostId === playerId) || (user?.id && activeBattle.hostId === user.id))
  );
  const iAmFinished = Boolean(myPlayerRecord?.finished);
  const isPlayingLive = activeBattle?.status === "live" && !iAmFinished && Boolean(currentQuestion);

  const activeBattleRef = useRef(activeBattle);
  const currentQuestionRef = useRef(currentQuestion);
  const secondsLeftRef = useRef(secondsLeft);
  const revealedRef = useRef(revealed);
  const submittingAnswerRef = useRef(false);

  useEffect(() => {
    activeBattleRef.current = activeBattle;
    currentQuestionRef.current = currentQuestion;
    secondsLeftRef.current = secondsLeft;
    revealedRef.current = revealed;
  }, [activeBattle, currentQuestion, secondsLeft, revealed]);

  const handleSubmitBattleAnswer = useCallback(
    async (chosenIdx) => {
      const battle = activeBattleRef.current;
      const question = currentQuestionRef.current;
      if (!battle || revealedRef.current || submittingAnswerRef.current || !question) return;
      submittingAnswerRef.current = true;
      revealedRef.current = true;
      setSelectedIdx(chosenIdx);
      setRevealed(true);

      try {
        const res = await battleApi.submitAnswer(battle.code, {
          playerId,
          playerName: playerName || user?.name || "Player",
          questionIndex: qIndex,
          selectedIndex: chosenIdx,
          remainingSeconds: secondsLeftRef.current,
        });
        setActiveBattle(res.battle);
        setLastFeedback({ isCorrect: res.isCorrect, earned: res.earned });
        if (res.isCorrect) {
          playSound("correct");
          triggerHaptic("success");
        } else {
          playSound("incorrect");
          triggerHaptic("error");
        }
      } catch (err) {
        revealedRef.current = false;
        setRevealed(false);
        setSelectedIdx(null);
        toast({ title: "Answer sync error", description: err.message, variant: "error" });
      } finally {
        submittingAnswerRef.current = false;
      }
    },
    [playerId, playerName, qIndex, toast, user]
  );

  // Per-question live battle countdown timer (clean 1s setTimeout without polling jitter)
  useEffect(() => {
    if (!isPlayingLive || revealed) return;
    if (secondsLeft <= 0) {
      handleSubmitBattleAnswer(null);
      return;
    }
    const timer = setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [isPlayingLive, revealed, secondsLeft, handleSubmitBattleAnswer]);

  const handleCreateBattle = async (e) => {
    e.preventDefault();
    const resolvedHost = hostName.trim() || user?.name || "Host";
    let payloadQuestions = [];
    let resolvedTitle = battleTitle.trim();

    setCreating(true);
    try {
      if (questionSource === "quiz") {
        const picked = myQuizzes.find((q) => q.code === selectedQuizCode);
        if (!picked) {
          toast({ title: "Select one of your quizzes first", variant: "warning" });
          return;
        }
        payloadQuestions = picked.questions;
        if (!resolvedTitle) resolvedTitle = `${picked.title} Battle`;
      } else if (questionSource === "daily") {
        const today = await dailyChallengeApi.getToday();
        payloadQuestions = today.questions || [];
        if (!resolvedTitle) resolvedTitle = `${today.title} Battle`;
      } else {
        const invalid = customQuestions.findIndex(
          (q) => !q.prompt.trim() || q.options.some((o) => !o.trim())
        );
        if (invalid !== -1) {
          toast({
            title: `Complete Battle Question ${invalid + 1}`,
            description: "Fill in the prompt and all 4 options.",
            variant: "warning",
          });
          return;
        }
        payloadQuestions = customQuestions.map((q) => ({
          ...q,
          prompt: q.prompt.trim(),
          options: q.options.map((o) => o.trim()),
        }));
        if (!resolvedTitle) resolvedTitle = "Friend Quiz Battle";
      }

      const res = await battleApi.create({
        title: resolvedTitle,
        hostName: resolvedHost,
        timerSeconds: payloadQuestions[0]?.timer || 25,
        questions: payloadQuestions,
      });

      setActiveBattle(res.battle);
      setPlayerId(res.playerId);
      setPlayerName(resolvedHost);
      setQIndex(0);
      setSelectedIdx(null);
      setRevealed(false);
      setLastFeedback(null);
      setSavedPrompts({});
      setSecondsLeft(res.battle.questions?.[0]?.timer || 25);
      triggerHaptic("success");
      toast({
        title: "Battle Room Ready!",
        description: `Share code ${res.battle.code} to challenge your friends.`,
        variant: "success",
      });
    } catch (err) {
      toast({ title: "Could not create battle", description: err.message, variant: "error" });
    } finally {
      setCreating(false);
    }
  };

  const handleJoinBattle = async (e, explicitCode = null) => {
    e?.preventDefault();
    const targetCode = String(explicitCode || joinCode || "").replace(/\D/g, "");
    if (targetCode.length < 6) {
      toast({ title: "Enter all 6 digits of the Battle Code", variant: "warning" });
      return;
    }
    const resolvedName = joinName.trim() || user?.name || "Challenger";
    setJoining(true);
    try {
      const res = await battleApi.join(targetCode, resolvedName);
      setActiveBattle(res.battle);
      setPlayerId(res.playerId);
      setPlayerName(resolvedName);
      setQIndex(0);
      setSelectedIdx(null);
      setRevealed(false);
      setLastFeedback(null);
      setSavedPrompts({});
      setSecondsLeft(res.battle.questions?.[0]?.timer || 25);
      triggerHaptic("success");
      toast({
        title: "Joined Battle Arena!",
        description: `Ready to compete in ${res.battle.title}.`,
        variant: "success",
      });
    } catch (err) {
      toast({ title: "Could not join battle", description: err.message, variant: "error" });
    } finally {
      setJoining(false);
    }
  };

  const handleStartBattle = async () => {
    if (!activeBattle) return;
    setStarting(true);
    triggerHaptic("medium");
    try {
      const started = await battleApi.start(activeBattle.code, playerId);
      setActiveBattle(started);
      setQIndex(0);
      setSelectedIdx(null);
      setRevealed(false);
      setLastFeedback(null);
      setSecondsLeft(started.questions?.[0]?.timer || 25);
    } catch (err) {
      toast({ title: "Could not start battle", description: err.message, variant: "error" });
    } finally {
      setStarting(false);
    }
  };

  const handleNextQuestion = () => {
    triggerHaptic("light");
    const total = activeBattle?.questions?.length || 0;
    if (qIndex + 1 < total) {
      const nextIdx = qIndex + 1;
      setQIndex(nextIdx);
      setSelectedIdx(null);
      setRevealed(false);
      setLastFeedback(null);
      setSecondsLeft(activeBattle.questions[nextIdx]?.timer || 25);
    }
  };

  const handleCopyBattleCode = async () => {
    if (!activeBattle?.code) return;
    try {
      await navigator.clipboard.writeText(activeBattle.code);
      triggerHaptic("light");
      toast({ title: `Battle Code ${activeBattle.code} Copied!`, variant: "success" });
    } catch {
      toast({ title: `Code: ${activeBattle.code}`, variant: "info" });
    }
  };

  const handleShareBattle = async () => {
    if (!activeBattle?.code) return;
    const shareUrl = `${window.location.origin}/battle?code=${activeBattle.code}`;
    const text = `Challenge me in a live Quizo Battle "${activeBattle.title}"! Enter code ${activeBattle.code}: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: activeBattle.title, text, url: shareUrl });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Battle Invite Copied!", description: "Send it to your friends to join.", variant: "success" });
    } catch {
      toast({ title: `Share code ${activeBattle.code}`, variant: "info" });
    }
  };

  const handleBookmarkBattleQ = async () => {
    if (!currentQuestion || savedPrompts[currentQuestion.prompt]) return;
    triggerHaptic("light");
    try {
      await bookmarkApi.save({
        sourceType: "battle",
        sessionCode: activeBattle?.code || "",
        sessionTitle: activeBattle?.title || "Quiz Battle",
        questionId: currentQuestion.id,
        prompt: currentQuestion.prompt,
        imageUrl: currentQuestion.imageUrl || "",
        options: currentQuestion.options || [],
        correctIndex: currentQuestion.correctIndex ?? 0,
        explanation: currentQuestion.explanation || "",
      });
      setSavedPrompts((prev) => ({ ...prev, [currentQuestion.prompt]: true }));
      toast({ title: "Question Saved!", variant: "success" });
    } catch (err) {
      toast({ title: "Could not save question", description: err.message, variant: "error" });
    }
  };

  const getOptionState = (idx) => {
    if (!revealed) return selectedIdx === idx ? "selected" : "idle";
    if (idx === Number(currentQuestion?.correctIndex)) return "correct";
    if (idx === selectedIdx && idx !== Number(currentQuestion?.correctIndex)) return "incorrect";
    return "disabled";
  };

  const formatCode = (c) => `${String(c).slice(0, 3)} ${String(c).slice(3, 6)}`;
  const winner = activeBattle?.players?.[0] || null;

  return (
    <MobileShell showNav={!isPlayingLive}>
      <TopBar
        title="Quiz Battle"
        subtitle={activeBattle ? `Battle Room ${formatCode(activeBattle.code)}` : "Real-Time Friend Arena"}
        onBack={() => {
          if (activeBattle) {
            setActiveBattle(null);
          } else {
            router.push("/home");
          }
        }}
        rightSlot={
          activeBattle && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3E6] px-2.5 py-1 text-[11px] font-extrabold text-[#F56E00] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]">
              <Radio className="h-3 w-3 animate-pulse" />
              {activeBattle.status === "finished" ? "Finished" : "Live"}
            </span>
          )
        }
      />

      <ConfettiBurst active={Boolean(activeBattle && (iAmFinished || activeBattle.status === "finished"))} />

      <div className="space-y-4 px-4 pb-10 pt-2">
        {!activeBattle ? (
          /* ================= HUB: CHALLENGE FRIENDS OR JOIN BATTLE ================= */
          <>
            <div className="overflow-hidden rounded-3xl bg-linear-to-br from-[#0A1D4D] via-[#132F73] to-[#1E3A8A] p-5 text-white shadow-[0_12px_28px_rgba(10,29,77,0.22)]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF7A00] px-3 py-1 text-[11px] font-extrabold">
                <Swords className="h-3.5 w-3.5" />
                Real-Time Arena
              </span>
              <h1 className="mt-3 text-[21px] font-extrabold leading-tight">
                Challenge Friends Live
              </h1>
              <p className="mt-1 text-[12.5px] leading-relaxed text-white/80">
                Create a Battle Room, share your 6-digit Battle Code, compete in real time, and
                watch live scores update to crown the winner!
              </p>
            </div>

            {/* Create vs Join Switcher */}
            <div className="grid grid-cols-2 rounded-full bg-subtle p-1">
              {[
                { id: "create", label: "Challenge Friends" },
                { id: "join", label: "Join by Code" },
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
                      ? "bg-[#FF7A00] text-white shadow-xs"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {loadingHub ? (
              <SkeletonSessionCard />
            ) : tab === "create" ? (
              <form onSubmit={handleCreateBattle} className="space-y-3.5">
                <Card padding="md" className="space-y-3">
                  <div>
                    <label
                      htmlFor="battle-host-name"
                      className="mb-1 block text-[12.5px] font-bold text-ink-secondary"
                    >
                      Your Battle Name
                    </label>
                    <input
                      id="battle-host-name"
                      type="text"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="Enter your name"
                      className="quizo-input-wrap w-full rounded-2xl border px-3.5 py-2.5 text-[14px] font-semibold text-ink focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="battle-title"
                      className="mb-1 block text-[12.5px] font-bold text-ink-secondary"
                    >
                      Battle Title
                    </label>
                    <input
                      id="battle-title"
                      type="text"
                      value={battleTitle}
                      onChange={(e) => setBattleTitle(e.target.value)}
                      placeholder="e.g. Friday Friends Showdown"
                      className="quizo-input-wrap w-full rounded-2xl border px-3.5 py-2.5 text-[14px] font-semibold text-ink focus:outline-none"
                    />
                  </div>

                  <div>
                    <p className="mb-1.5 text-[12.5px] font-bold text-ink-secondary">
                      Choose Battle Questions
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "quiz", label: "My Quizzes" },
                        { id: "daily", label: "Daily Set" },
                        { id: "custom", label: "Custom Qs" },
                      ].map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => setQuestionSource(src.id)}
                          className={`min-h-10 cursor-pointer rounded-xl border text-[12px] font-bold transition ${
                            questionSource === src.id
                              ? "border-[#FF7A00] bg-[#FFF3E6] text-[#C25E00] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]"
                              : "border-border-subtle bg-surface text-ink-secondary hover:text-ink"
                          }`}
                        >
                          {src.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {questionSource === "quiz" && (
                    <div className="space-y-2">
                      {myQuizzes.length === 0 ? (
                        <p className="rounded-xl bg-subtle p-3 text-[12px] text-ink-secondary">
                          No quizzes created yet. Pick <strong>Daily Set</strong> or{" "}
                          <strong>Custom Qs</strong>, or create a quiz first.
                        </p>
                      ) : (
                        myQuizzes.map((qz) => (
                          <button
                            key={qz.code}
                            type="button"
                            onClick={() => setSelectedQuizCode(qz.code)}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                              selectedQuizCode === qz.code
                                ? "border-[#1E3A8A] bg-[#EAF1FD] dark:border-[#60A5FA] dark:bg-[#1E3A8A]/30"
                                : "border-border-subtle bg-canvas"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-bold text-ink">
                                {qz.title}
                              </p>
                              <p className="text-[11px] text-ink-secondary">
                                {qz.questions?.length || 0} questions
                              </p>
                            </div>
                            {selectedQuizCode === qz.code && (
                              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#1E3A8A] dark:text-[#60A5FA]" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {questionSource === "daily" && (
                    <div className="rounded-xl border border-[#DCE8FB] bg-[#EAF1FD] px-3 py-2.5 text-[12px] font-medium text-[#1E3A8A] dark:border-[#3B82F6]/35 dark:bg-[#1E3A8A]/25 dark:text-[#93C5FD]">
                      Uses today&apos;s fresh 5-question Daily Challenge set for a fast head-to-head
                      battle!
                    </div>
                  )}

                  {questionSource === "custom" && (
                    <div className="space-y-3">
                      {customQuestions.map((cq, ci) => (
                        <div
                          key={cq.id}
                          className="space-y-2 rounded-2xl border border-border-subtle bg-canvas p-3"
                        >
                          <p className="text-[12px] font-extrabold text-ink">
                            Battle Question {ci + 1}
                          </p>
                          <input
                            type="text"
                            value={cq.prompt}
                            onChange={(e) =>
                              setCustomQuestions((prev) =>
                                prev.map((x, idx) =>
                                  idx === ci ? { ...x, prompt: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Enter battle question..."
                            className="quizo-input-field w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-[13px] focus:outline-none"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            {cq.options.map((opt, oi) => {
                              const isCorrectOpt = cq.correctIndex === oi;
                              return (
                                <div
                                  key={oi}
                                  className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 ${
                                    isCorrectOpt
                                      ? "border-[#22A06B] bg-[#E8F7F0] dark:border-[#4ADE80] dark:bg-[#15803D]/25"
                                      : "border-border-subtle bg-surface"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    aria-label={`Mark Option ${oi + 1} as correct answer`}
                                    aria-pressed={isCorrectOpt}
                                    onClick={() =>
                                      setCustomQuestions((prev) =>
                                        prev.map((x, idx) =>
                                          idx === ci ? { ...x, correctIndex: oi } : x
                                        )
                                      )
                                    }
                                    className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-extrabold transition ${
                                      isCorrectOpt
                                        ? "border-[#22A06B] bg-[#22A06B] text-white"
                                        : "border-border-strong bg-canvas text-ink-secondary hover:border-[#22A06B]"
                                    }`}
                                  >
                                    {isCorrectOpt ? "✓" : oi + 1}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) =>
                                      setCustomQuestions((prev) =>
                                        prev.map((x, idx) => {
                                          if (idx !== ci) return x;
                                          const nextOpts = [...x.options];
                                          nextOpts[oi] = e.target.value;
                                          return { ...x, options: nextOpts };
                                        })
                                      )
                                    }
                                    placeholder={`Option ${oi + 1}${isCorrectOpt ? " (Correct)" : ""}`}
                                    className={`min-w-0 flex-1 bg-transparent py-0.5 text-[12px] text-ink focus:outline-none ${
                                      isCorrectOpt ? "font-bold" : ""
                                    }`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          setCustomQuestions((prev) => [
                            ...prev,
                            makeCustomBattleQ(prev.length + 1),
                          ])
                        }
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-[12px] font-bold text-[#1E3A8A] dark:text-[#60A5FA]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Question
                      </button>
                    </div>
                  )}
                </Card>

                <button
                  type="submit"
                  disabled={creating}
                  className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-6 text-[15px] font-extrabold text-white shadow-[0_8px_20px_rgba(255,122,0,0.35)] transition active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creating ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Swords className="h-5 w-5" />
                  )}
                  <span>{creating ? "Creating Battle..." : "Create Battle Room & Get Code"}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <Card padding="md">
                  <form onSubmit={handleJoinBattle} className="space-y-3">
                    <p className="text-[12.5px] font-bold text-ink-secondary">
                      Enter 6-digit Battle Code
                    </p>
                    <CodeInput value={joinCode} onChange={setJoinCode} variant="surface" />

                    <div>
                      <label
                        htmlFor="battle-join-name"
                        className="mb-1 block text-[12px] font-bold text-ink-secondary"
                      >
                        Your Challenger Name
                      </label>
                      <input
                        id="battle-join-name"
                        type="text"
                        value={joinName}
                        onChange={(e) => setJoinName(e.target.value)}
                        placeholder="Enter your name"
                        className="quizo-input-wrap w-full rounded-full border px-3.5 py-2.5 text-[13.5px] font-semibold focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={joining}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[15px] font-extrabold text-white shadow-card transition active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span>{joining ? "Joining Arena..." : "Join Live Battle"}</span>
                      <ArrowRight className="h-4.5 w-4.5" />
                    </button>
                  </form>
                </Card>

                {openBattles.filter((b) => b.status !== "finished").length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="text-[15px] font-extrabold text-ink">Open Battle Rooms</h2>
                    {openBattles
                      .filter((b) => b.status !== "finished")
                      .map((b) => (
                        <Card
                          key={b.code}
                          tint="amber"
                          padding="md"
                          onClick={() => handleJoinBattle(null, b.code)}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="num-tabular text-[11px] font-extrabold text-[#C25E00] dark:text-[#FDBA74]">
                              Code {formatCode(b.code)} • {b.players?.length || 1} players
                            </p>
                            <p className="truncate text-[14.5px] font-extrabold text-ink">
                              {b.title}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#FF7A00] px-3 py-1.5 text-[12px] font-extrabold text-white">
                            Join
                          </span>
                        </Card>
                      ))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : activeBattle.status === "waiting" ? (
          /* ================= WAITING BATTLE LOBBY ================= */
          <div className="animate-fade-up space-y-4">
            <Card tint="navy" padding="lg" className="text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#FFB866]">
                Battle Code — Share With Friends
              </p>
              <p className="num-tabular mt-1.5 text-[34px] font-extrabold tracking-[0.14em] text-white">
                {formatCode(activeBattle.code)}
              </p>
              <p className="mt-1 text-[13px] font-semibold text-white/80">
                {activeBattle.title} • {activeBattle.questions?.length || 0} questions
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyBattleCode}
                  className="flex min-h-10.5 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white/15 px-4 text-[13px] font-bold text-white transition hover:bg-white/25"
                >
                  <Copy className="h-4 w-4" />
                  Copy Code
                </button>
                <button
                  type="button"
                  onClick={handleShareBattle}
                  className="flex min-h-10.5 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[13px] font-extrabold text-white transition hover:bg-[#EA6B00]"
                >
                  <Share2 className="h-4 w-4" />
                  Invite Friends
                </button>
              </div>
            </Card>

            {/* Real Scannable QR Code for Joining Battle */}
            <QrCodeCard code={activeBattle.code} title={activeBattle.title} path="/battle" />

            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                  <Users className="h-4.5 w-4.5 text-[#FF7A00]" />
                  Challengers Joined ({activeBattle.players?.length || 0})
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                  <Radio className="h-3 w-3 animate-pulse" />
                  Syncing live
                </span>
              </div>

              <div className="space-y-2">
                {(activeBattle.players || []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl border border-border-subtle bg-canvas px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar name={p.name} size="sm" online />
                      <div>
                        <p className="text-[13.5px] font-extrabold text-ink">
                          {p.name} {p.id === playerId ? "(You)" : ""}
                        </p>
                        <p className="text-[11px] font-medium text-ink-secondary">
                          {p.isHost ? "Battle Host" : "Challenger"}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#E8F7F0] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] dark:bg-[#15803D]/25 dark:text-[#4ADE80]">
                      Ready
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {isBattleHost ? (
              <button
                type="button"
                disabled={starting}
                onClick={handleStartBattle}
                className="flex min-h-13.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-6 text-[16px] font-extrabold text-white shadow-[0_8px_22px_rgba(255,122,0,0.38)] transition active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Play className="h-5 w-5 fill-white" />
                <span>{starting ? "Starting..." : "Start Live Battle Now"}</span>
              </button>
            ) : (
              <Card tint="lime" padding="md" className="text-center">
                <div className="flex flex-col items-center gap-2 py-1">
                  <Loader2 className="h-5 w-5 animate-spin text-[#FF7A00]" />
                  <p className="text-[14.5px] font-extrabold text-ink">
                    Waiting for {activeBattle.hostName || "Host"} to Start
                  </p>
                  <p className="text-[12px] text-ink-secondary">
                    The battle will begin automatically as soon as the host taps Start.
                  </p>
                </div>
              </Card>
            )}
          </div>
        ) : isPlayingLive ? (
          /* ================= LIVE BATTLE ARENA ================= */
          <div className="space-y-3.5">
            {/* Real-Time Live Scoreboard Strip */}
            <div className="rounded-2xl border border-[#DCE8FB] bg-[#0A1D4D] p-3 text-white shadow-card">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#FFB866]">
                <span className="inline-flex items-center gap-1">
                  <Swords className="h-3.5 w-3.5" />
                  LIVE SCORES
                </span>
                <span className="num-tabular text-white/80">
                  Q {qIndex + 1}/{activeBattle.questions?.length || 0} • {secondsLeft}s
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {(activeBattle.players || []).map((p) => (
                  <div
                    key={p.id}
                    className={`flex min-w-28 shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                      p.id === playerId
                        ? "bg-[#FF7A00] text-white"
                        : "bg-white/12 text-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-extrabold">
                        #{p.rank} {String(p.name || "Player").split(" ")[0]}
                      </p>
                      <p className="num-tabular text-[10px] opacity-85">
                        {p.answeredCount}/{activeBattle.questions?.length || 0} done
                      </p>
                    </div>
                    <span className="num-tabular text-[13px] font-extrabold">{p.score}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Timer Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAF1FD] dark:bg-subtle">
              <div
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (secondsLeft / (currentQuestion.timer || 25)) * 100)
                  )}%`,
                }}
                className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                  secondsLeft <= 6
                    ? "bg-[#E5484D]"
                    : "bg-linear-to-r from-[#1E3A8A] to-[#FF7A00]"
                }`}
              />
            </div>

            {/* Question Card + Save Button */}
            <div className="rounded-3xl border border-[#FDE2C4] bg-[#FFF8F0] p-5 shadow-card dark:border-[#FF7A00]/30 dark:bg-[#1E1A18]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF7A00] px-3 py-1 text-[11.5px] font-bold text-white">
                  <Clock className="h-3.5 w-3.5" />
                  {secondsLeft}s
                </span>
                <button
                  type="button"
                  onClick={handleBookmarkBattleQ}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-[11.5px] font-bold ${
                    savedPrompts[currentQuestion.prompt]
                      ? "bg-[#E8F7F0] text-[#15803D] dark:bg-[#15803D]/25 dark:text-[#4ADE80]"
                      : "border border-border-subtle bg-surface text-ink"
                  }`}
                >
                  {savedPrompts[currentQuestion.prompt] ? (
                    <>
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" />
                      Save
                    </>
                  )}
                </button>
              </div>

              <h2 className="mt-3 text-[17.5px] font-extrabold leading-relaxed text-ink">
                {currentQuestion.prompt}
              </h2>

              {currentQuestion.imageUrl && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-black/10 bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.imageUrl}
                    alt="Battle question visual"
                    className="mx-auto max-h-48 w-full rounded-xl object-contain"
                  />
                </div>
              )}
            </div>

            {/* Options */}
            <div className="space-y-2.5">
              {(currentQuestion.options || []).slice(0, 4).map((opt, idx) => (
                <OptionButton
                  key={idx}
                  index={idx}
                  label={opt}
                  state={getOptionState(idx)}
                  disabled={revealed}
                  onClick={() => handleSubmitBattleAnswer(idx)}
                />
              ))}
            </div>

            {revealed && (
              <div className="animate-fade-up space-y-2.5">
                <div
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    lastFeedback?.isCorrect
                      ? "border-[#86EFAC] bg-[#E8F7F0] text-[#15803D] dark:border-[#4ADE80]/40 dark:bg-[#15803D]/25 dark:text-[#4ADE80]"
                      : "border-[#FECACA] bg-[#FFF5F5] text-[#B91C1C] dark:border-[#F87171]/40 dark:bg-[#DC2626]/25 dark:text-[#FCA5A5]"
                  }`}
                >
                  <span className="flex items-center gap-2 text-[14px] font-extrabold">
                    {lastFeedback?.isCorrect ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <XCircle className="h-5 w-5" />
                    )}
                    {lastFeedback?.isCorrect
                      ? `Correct! +${lastFeedback.earned} pts`
                      : "Incorrect"}
                  </span>
                  <span className="num-tabular flex items-center gap-1 text-[12px] font-bold">
                    <Flame className="h-3.5 w-3.5" />
                    {myPlayerRecord?.streak || 0}x
                  </span>
                </div>

                {qIndex + 1 < (activeBattle.questions?.length || 0) && (
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0A1D4D] px-5 text-[15px] font-extrabold text-white dark:bg-[#2563EB]"
                  >
                    <span>Next Battle Question ({qIndex + 2}/{activeBattle.questions?.length || 0})</span>
                    <ArrowRight className="h-4.5 w-4.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          /* ================= LIVE WINNER PODIUM & FINAL SCORES ================= */
          <div className="animate-fade-up space-y-4">
            <div className="rounded-3xl bg-linear-to-br from-[#0A1D4D] via-[#122D6E] to-[#1E3A8A] p-5 text-center text-white shadow-card">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FF7A00] shadow-[0_6px_18px_rgba(255,122,0,0.45)]">
                <Crown className="h-7 w-7 text-white" />
              </div>
              <p className="mt-3 text-[11px] font-extrabold uppercase tracking-widest text-[#FFB866]">
                {activeBattle.status === "finished" ? "Battle Winner" : "Current Battle Leader"}
              </p>
              <h2 className="mt-1 text-[24px] font-extrabold">
                {winner?.name || "Champion"} {activeBattle.status === "finished" ? "Wins!" : "Leads!"}
              </h2>
              <p className="num-tabular mt-1 text-[13.5px] font-semibold text-white/80">
                {winner?.score || 0} pts • {winner?.correctCount || 0}/
                {activeBattle.questions?.length || 0} correct
              </p>
            </div>

            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                  <Trophy className="h-4.5 w-4.5 text-[#FF7A00]" />
                  Live Battle Standings
                </h3>
                <span className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                  {activeBattle.status === "finished" ? "Final" : "Updating live..."}
                </span>
              </div>

              <div className="space-y-2">
                {(activeBattle.players || []).map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${
                      p.rank === 1
                        ? "border-[#FED7AA] bg-[#FFF5E6] dark:border-[#FF7A00]/45 dark:bg-[#FF7A00]/18"
                        : p.id === playerId
                          ? "border-[#93B0E6] bg-[#EAF1FD] dark:border-[#60A5FA]/45 dark:bg-[#1E3A8A]/25"
                          : "border-border-subtle bg-canvas"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="num-tabular w-6 text-center text-[14px] font-extrabold text-ink">
                        #{p.rank}
                      </span>
                      <Avatar name={p.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-extrabold text-ink">
                          {p.name} {p.id === playerId ? "(You)" : ""}
                        </p>
                        <p className="num-tabular text-[11px] font-medium text-ink-secondary">
                          {p.correctCount}/{activeBattle.questions?.length || 0} correct •{" "}
                          {p.finished ? "Finished ✓" : `Playing Q${p.answeredCount + 1}...`}
                        </p>
                      </div>
                    </div>
                    <span className="num-tabular shrink-0 text-[15px] font-extrabold text-[#FF7A00]">
                      {p.score} pts
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveBattle(null);
                  setQIndex(0);
                  setSelectedIdx(null);
                  setRevealed(false);
                }}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface px-4 text-[13.5px] font-bold text-ink"
              >
                <Swords className="h-4 w-4 text-[#FF7A00]" />
                New Battle
              </button>
              <button
                type="button"
                onClick={() => router.push("/home")}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-[#0A1D4D] px-4 text-[13.5px] font-extrabold text-white dark:bg-[#2563EB]"
              >
                Back to Home
              </button>
            </div>
          </div>
        )}
      </div>
    </MobileShell>
  );
}

export default function QuizBattlePage() {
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
      <QuizBattleContent />
    </Suspense>
  );
}
