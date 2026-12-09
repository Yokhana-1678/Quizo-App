"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  Loader2,
  LogOut,
  Pause,
  Play,
  XCircle,
  Zap,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Badge } from "@/components/Badge";
import { Modal } from "@/components/Modal";
import { OptionButton } from "@/components/OptionButton";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { bookmarkApi, sessionApi } from "@/lib/api";
import {
  clearQuizAttempt,
  getQuizAttempt,
  pauseQuizAttempt,
  saveQuizAttempt,
} from "@/lib/quizAttempt";
import { playSound, triggerHaptic } from "@/lib/device";
import { useToast } from "@/components/ToastProvider";

const LETTERS = ["A", "B", "C", "D"];

/**
 * Distinct, harmonious pastel theme for every question screen (cycles cleanly across Q1..QN)
 * Keeps high-contrast dark navy (#0F1F4D) text while giving each question its own fresh identity.
 */
const QUESTION_PASTELS = [
  {
    name: "Peach",
    pageBg: "bg-[#FFFBF6] dark:bg-canvas",
    card: "border-[#FED7AA] bg-[#FFF3E6] dark:border-[#FF7A00]/35 dark:bg-[#221A14]",
    pill: "bg-white text-[#C25E00] border border-[#FED7AA] dark:bg-[#2E2118] dark:text-[#FDBA74] dark:border-[#FF7A00]/40",
    subPill: "bg-[#FFE4C4] text-[#9A3412] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]",
  },
  {
    name: "Sky Blue",
    pageBg: "bg-[#F5F9FF] dark:bg-canvas",
    card: "border-[#BFDBFE] bg-[#EAF3FF] dark:border-[#3B82F6]/35 dark:bg-[#141D2E]",
    pill: "bg-white text-[#1D4ED8] border border-[#BFDBFE] dark:bg-[#1A2842] dark:text-[#93C5FD] dark:border-[#60A5FA]/40",
    subPill: "bg-[#DBEAFE] text-[#1E3A8A] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]",
  },
  {
    name: "Lavender",
    pageBg: "bg-[#FAF7FF] dark:bg-canvas",
    card: "border-[#DDD6FE] bg-[#F3EEFF] dark:border-[#8B5CF6]/35 dark:bg-[#1D182E]",
    pill: "bg-white text-[#6D28D9] border border-[#DDD6FE] dark:bg-[#271F40] dark:text-[#DDD6FE] dark:border-[#A78BFA]/40",
    subPill: "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]",
  },
  {
    name: "Mint",
    pageBg: "bg-[#F5FDF9] dark:bg-canvas",
    card: "border-[#A7F3D0] bg-[#ECFDF5] dark:border-[#22C55E]/35 dark:bg-[#13241C]",
    pill: "bg-white text-[#047857] border border-[#A7F3D0] dark:bg-[#183125] dark:text-[#86EFAC] dark:border-[#4ADE80]/40",
    subPill: "bg-[#D1FAE5] text-[#065F46] dark:bg-[#16A34A]/20 dark:text-[#86EFAC]",
  },
  {
    name: "Butter",
    pageBg: "bg-[#FFFDF4] dark:bg-canvas",
    card: "border-[#FDE68A] bg-[#FEF9E7] dark:border-[#F59E0B]/35 dark:bg-[#241E12]",
    pill: "bg-white text-[#B45309] border border-[#FDE68A] dark:bg-[#302616] dark:text-[#FCD34D] dark:border-[#FBBF24]/40",
    subPill: "bg-[#FEF3C7] text-[#92400E] dark:bg-[#D97706]/20 dark:text-[#FCD34D]",
  },
  {
    name: "Rose",
    pageBg: "bg-[#FFF8F9] dark:bg-canvas",
    card: "border-[#FECDD3] bg-[#FFF0F3] dark:border-[#F43F5E]/35 dark:bg-[#26161C]",
    pill: "bg-white text-[#BE123C] border border-[#FECDD3] dark:bg-[#351B24] dark:text-[#FDA4AF] dark:border-[#FB7185]/40",
    subPill: "bg-[#FFE4E6] text-[#9F1239] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]",
  },
];

/**
 * Single-question page view (mounted fresh per ?code=...&q=<1..N> via React key)
 * - Horizontal depleting time-limit line right above the question card
 * - 4 tappable answer options (A, B, C, D)
 * - Selecting an option locks/highlights it while the top time-limit line counts down
 * - When the timer line reaches 0s (or user taps "Review Now"), automatically reviews
 *   the answer as Correct or Wrong
 * - If Wrong (or Time's Up), presents a prominent "Check Correct Answer" button that
 *   opens the dedicated explanation page (/quiz/review?code=...&q=...)
 */
function QuizQuestionView({ code, qNum }) {
  const router = useRouter();
  const { toast } = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [attempt, setAttempt] = useState(() => getQuizAttempt(code));

  const qIndex = Math.max(0, qNum - 1);
  const existingAnswer = attempt.answersByIndex?.[qIndex] || null;

  const [selectedIdx, setSelectedIdx] = useState(
    existingAnswer ? existingAnswer.selectedIndex : null
  );
  const [revealed, setRevealed] = useState(Boolean(existingAnswer));
  const [lastEarned, setLastEarned] = useState(existingAnswer?.earned || 0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [isPaused, setIsPaused] = useState(false);
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  // Keep latest selectedIdx readable inside timer callback without resetting countdown
  const selectedRef = useRef(selectedIdx);
  const revealedRef = useRef(revealed);

  useEffect(() => {
    selectedRef.current = selectedIdx;
  }, [selectedIdx]);

  useEffect(() => {
    revealedRef.current = revealed;
  }, [revealed]);

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getSessionByCode(code)
      .then((data) => {
        if (!active) return;
        if (data.type === "quiz") {
          if (sessionApi.isCurrentUserHost(data)) {
            toast({
              title: "Host Dashboard",
              description: "Only participants attend the quiz. Monitor players and live leaderboard here.",
              variant: "info",
            });
            router.replace(`/lobby?code=${data.code}`);
            return;
          }
          if (data.status === "waiting") {
            toast({
              title: "Waiting for Host",
              description: `${data.hostName || "The host"} hasn't started this quiz yet.`,
              variant: "info",
            });
            router.replace(`/lobby?code=${data.code}`);
            return;
          }
          if (data.status === "finished") {
            toast({
              title: "Quiz Ended",
              description: "This quiz session has ended. Viewing the leaderboard.",
              variant: "info",
            });
            router.replace(`/results?code=${data.code}`);
            return;
          }
          setSession(data);
          const qObj = data.questions?.[qIndex];
          const stored = getQuizAttempt(data.code);
          setAttempt(stored);
          if (stored.answersByIndex?.[qIndex]) {
            const ans = stored.answersByIndex[qIndex];
            setSelectedIdx(ans.selectedIndex);
            setRevealed(true);
            setLastEarned(ans.earned || 0);
            setSecondsLeft(0);
            if (stored.paused) {
              const unpaused = saveQuizAttempt(data.code, {
                ...stored,
                paused: false,
              });
              setAttempt(unpaused);
            }
          } else if (
            stored.paused &&
            stored.currentQuestionIndex === qIndex &&
            typeof stored.remainingSeconds === "number" &&
            stored.remainingSeconds > 0
          ) {
            setSecondsLeft(stored.remainingSeconds);
            setSelectedIdx(stored.selectedIdx ?? null);
            const resumed = saveQuizAttempt(data.code, {
              ...stored,
              title: data.title,
              totalQuestions: data.questions?.length || 0,
              paused: false,
            });
            setAttempt(resumed);
          } else {
            setSecondsLeft(qObj?.timer || 30);
            saveQuizAttempt(data.code, {
              ...stored,
              title: data.title,
              totalQuestions: data.questions?.length || 0,
              currentQuestionIndex: qIndex,
              paused: false,
            });
          }
        } else {
          router.replace(`/poll?code=${data.code}`);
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
  }, [code, qIndex, router, toast]);

  const currentQuestion = session?.questions?.[qIndex];
  const totalQuestions = session?.questions?.length || 0;
  const totalTimer = currentQuestion?.timer || 30;

  // Automatically reviews the user's selected answer (or unanswered timeout)
  const evaluateAnswer = useCallback(
    (chosenIdx, timedOut = false, remainingSec = 0) => {
      if (revealedRef.current || !currentQuestion || !session) return;
      revealedRef.current = true;
      setRevealed(true);
      setSelectedIdx(chosenIdx);

      const isCorrect = chosenIdx !== null && chosenIdx === currentQuestion.correctIndex;
      const latest = getQuizAttempt(session.code);

      let earned = 0;
      let nextStreak = 0;
      let nextMaxStreak = latest.maxStreak || 0;
      let nextScore = latest.score || 0;

      if (isCorrect) {
        const speedBonus = Math.round((remainingSec / Math.max(1, totalTimer)) * 100);
        nextStreak = (latest.streak || 0) + 1;
        const streakBonus = (nextStreak - 1) * 40;
        earned = 200 + speedBonus + streakBonus;
        nextScore += earned;
        nextMaxStreak = Math.max(nextMaxStreak, nextStreak);
        playSound("correct");
        triggerHaptic("success");
      } else {
        nextStreak = 0;
        playSound("incorrect");
        triggerHaptic("error");
      }

      const answerEntry = {
        questionIndex: qIndex,
        questionId: currentQuestion.id,
        prompt: currentQuestion.prompt,
        options: currentQuestion.options,
        selectedIndex: chosenIdx,
        correctIndex: currentQuestion.correctIndex,
        isCorrect,
        timedOut: timedOut && chosenIdx === null,
        earned,
        explanation: currentQuestion.explanation || "",
        whyWrong: currentQuestion.whyWrong || "",
      };

      const nextAttempt = {
        ...latest,
        code: session.code,
        title: session.title,
        totalQuestions: session.questions?.length || 0,
        currentQuestionIndex: qIndex,
        remainingSeconds: 0,
        selectedIdx: chosenIdx,
        paused: false,
        score: nextScore,
        streak: nextStreak,
        maxStreak: nextMaxStreak,
        answersByIndex: {
          ...(latest.answersByIndex || {}),
          [qIndex]: answerEntry,
        },
      };

      saveQuizAttempt(session.code, nextAttempt);
      setAttempt(nextAttempt);
      setLastEarned(earned);
    },
    [currentQuestion, session, qIndex, totalTimer]
  );

  // Top time-limit countdown line -> pauses cleanly when isPaused is true, auto-reviews at 0s
  useEffect(() => {
    if (loading || !currentQuestion || revealed || isPaused || secondsLeft <= 0) return;

    const timer = setTimeout(() => {
      const next = secondsLeft - 1;
      setSecondsLeft(next);
      if (next <= 0) {
        evaluateAnswer(selectedRef.current, true, 0);
      } else if (next <= 5) {
        playSound("tick");
        triggerHaptic("light");
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [loading, currentQuestion, revealed, isPaused, secondsLeft, evaluateAnswer]);

  const handlePauseQuiz = () => {
    triggerHaptic("light");
    if (session) {
      const nextQIdx = revealed && qIndex + 1 < totalQuestions ? qIndex + 1 : qIndex;
      const savedSec =
        revealed && qIndex + 1 < totalQuestions
          ? session.questions?.[nextQIdx]?.timer || 30
          : Math.max(1, secondsLeft);
      const pausedState = pauseQuizAttempt(session.code, {
        title: session.title,
        totalQuestions,
        currentQuestionIndex: nextQIdx,
        remainingSeconds: savedSec,
        selectedIdx: revealed ? null : selectedIdx,
      });
      setAttempt(pausedState);
    }
    setIsPaused(true);
    setPauseModalOpen(true);
  };

  const handleResumeQuiz = () => {
    triggerHaptic("light");
    if (session) {
      const resumed = saveQuizAttempt(session.code, {
        ...getQuizAttempt(session.code),
        paused: false,
      });
      setAttempt(resumed);
    }
    setIsPaused(false);
    setPauseModalOpen(false);
  };

  const handleSaveAndExit = () => {
    triggerHaptic("medium");
    if (session) {
      const nextQIdx = revealed && qIndex + 1 < totalQuestions ? qIndex + 1 : qIndex;
      const savedSec =
        revealed && qIndex + 1 < totalQuestions
          ? session.questions?.[nextQIdx]?.timer || 30
          : Math.max(1, secondsLeft);
      pauseQuizAttempt(session.code, {
        title: session.title,
        totalQuestions,
        currentQuestionIndex: nextQIdx,
        remainingSeconds: savedSec,
        selectedIdx: revealed ? null : selectedIdx,
      });
    }
    setPauseModalOpen(false);
    toast({
      title: "Quiz Paused & Saved",
      description: "Continue anytime from Active Sessions on Home.",
      variant: "info",
    });
    router.push("/home");
  };

  // Clicking an option selects/highlights it; user can switch before time ends or wait for auto-review
  const handleSelectOption = (idx) => {
    if (revealed || isPaused) return;
    triggerHaptic("light");
    setSelectedIdx(idx);
  };

  // Navigate to the next separate question page (/quiz?code=...&q=<next>) or finish quiz
  const handleNextPage = async () => {
    if (!session) return;
    triggerHaptic("light");

    if (qIndex + 1 < totalQuestions) {
      router.push(`/quiz?code=${session.code}&q=${qIndex + 2}`);
      return;
    }

    // Last question finished -> save full result & open Leaderboard
    setSubmitting(true);
    try {
      const latest = getQuizAttempt(session.code);
      const orderedAnswers = session.questions.map((q, idx) => {
        const entry = latest.answersByIndex?.[idx];
        return (
          entry || {
            questionId: q.id,
            prompt: q.prompt,
            options: q.options,
            selectedIndex: null,
            correctIndex: q.correctIndex,
            isCorrect: false,
            earned: 0,
            explanation: q.explanation || "",
          }
        );
      });
      const correctCount = orderedAnswers.filter((a) => a.isCorrect).length;
      const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

      await sessionApi.submitQuizResult({
        code: session.code,
        score: latest.score || 0,
        accuracy,
        maxStreak: latest.maxStreak || 0,
        answers: orderedAnswers,
      });
      clearQuizAttempt(session.code);
      router.replace(`/results?code=${session.code}`);
    } catch {
      toast({
        title: "Could not save score",
        description: "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenCheckCorrectAnswer = () => {
    if (!session) return;
    triggerHaptic("medium");
    router.push(`/quiz/review?code=${session.code}&q=${qIndex + 1}`);
  };

  const handleBookmarkQuestion = async () => {
    if (!currentQuestion || bookmarked) return;
    triggerHaptic("light");
    try {
      await bookmarkApi.save({
        sourceType: "quiz",
        sessionCode: session?.code || "",
        sessionTitle: session?.title || "Quiz Session",
        questionId: currentQuestion.id,
        prompt: currentQuestion.prompt,
        imageUrl: currentQuestion.imageUrl || "",
        options: currentQuestion.options || [],
        correctIndex: currentQuestion.correctIndex ?? 0,
        explanation: currentQuestion.explanation || "",
        whyWrong: currentQuestion.whyWrong || "",
      });
      setBookmarked(true);
      toast({
        title: "Question Saved!",
        description: "Revisit this question anytime in Saved Questions.",
        variant: "success",
      });
    } catch (err) {
      toast({ title: "Could not save question", description: err.message, variant: "error" });
    }
  };

  const getOptionState = (idx) => {
    if (!revealed) {
      return selectedIdx === idx ? "selected" : "idle";
    }
    if (idx === currentQuestion?.correctIndex) return "correct";
    if (idx === selectedIdx && idx !== currentQuestion?.correctIndex) return "incorrect";
    return "disabled";
  };

  const timePct = totalTimer > 0 ? Math.max(0, Math.min(100, (secondsLeft / totalTimer) * 100)) : 0;
  const isUrgent = !revealed && timePct <= 22;
  const isWarning = !revealed && timePct > 22 && timePct <= 45;
  const isCorrectResult = revealed && selectedIdx === currentQuestion?.correctIndex;
  const pastel = QUESTION_PASTELS[qIndex % QUESTION_PASTELS.length];

  return (
    <MobileShell className={pastel.pageBg}>
      <TopBar
        title={session?.title || "Live Quiz"}
        subtitle={totalQuestions ? `Question ${qIndex + 1} of ${totalQuestions}` : ""}
        onBack={currentQuestion ? handlePauseQuiz : () => router.push("/home")}
        rightSlot={
          <div className="flex items-center gap-1.5">
            {currentQuestion && !revealed && (
              <button
                type="button"
                onClick={isPaused ? handleResumeQuiz : handlePauseQuiz}
                aria-label={isPaused ? "Resume quiz" : "Pause quiz"}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border px-3 text-[12px] font-bold shadow-xs transition active:scale-95 ${
                  isPaused
                    ? "border-[#FF7A00] bg-[#FF7A00] text-white"
                    : "border-border-subtle bg-surface text-ink hover:bg-subtle"
                }`}
              >
                {isPaused ? (
                  <Play className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Pause className="h-3.5 w-3.5 text-[#FF7A00]" />
                )}
                <span>{isPaused ? "Resume" : "Pause"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={currentQuestion ? handlePauseQuiz : () => router.push("/home")}
              aria-label="Exit quiz"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-[12px] font-bold text-ink shadow-xs transition hover:bg-subtle active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5 text-[#E5484D]" />
              <span>Exit</span>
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
            icon={Clock}
            title="Quiz Session Not Found"
            description="Create a new quiz or enter a valid 6-digit session code on Home."
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            {/* TOP HORIZONTAL TIME-LIMIT LINE (above question card) */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-[0_3px_12px_rgba(30,58,138,0.05)]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      isUrgent
                        ? "bg-state-error-bg text-state-error"
                        : "bg-brand-orange-soft text-[#F56E00] dark:text-[#FDBA74]"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                  </span>
                  <span className="truncate text-[13px] font-bold text-ink">
                    {revealed ? "Time Reviewed" : isPaused ? "Quiz Paused" : "Time Limit"}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge variant="navy" className="num-tabular">
                    {attempt.score || 0} pts
                  </Badge>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-[11.5px] font-bold text-badge-orange-ink">
                    <Flame className="h-3.5 w-3.5" />
                    {attempt.streak || 0}x
                  </span>
                  <span
                    className={`num-tabular text-[13.5px] font-extrabold ${
                      isUrgent
                        ? "text-state-error"
                        : isWarning
                          ? "text-state-warning"
                          : "text-[#1E3A8A] dark:text-[#60A5FA]"
                    }`}
                  >
                    {revealed ? "0s" : `${secondsLeft}s`} / {totalTimer}s
                  </span>
                </div>
              </div>

              {/* Smooth Depleting Time-Limit Line */}
              <div
                role="progressbar"
                aria-label="Question time remaining"
                aria-valuenow={secondsLeft}
                aria-valuemin={0}
                aria-valuemax={totalTimer}
                className="h-3 w-full overflow-hidden rounded-full bg-[#EAF1FD] dark:bg-subtle"
              >
                <div
                  style={{ width: `${revealed ? 0 : timePct}%` }}
                  className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                    isUrgent
                      ? "bg-[#E5484D]"
                      : isWarning
                        ? "bg-linear-to-r from-[#FF8A00] to-[#F59E0B]"
                        : "bg-linear-to-r from-[#1E3A8A] via-[#2B50B8] to-[#FF8A00] dark:from-[#3B82F6] dark:via-[#60A5FA] dark:to-[#FF8A00]"
                  }`}
                />
              </div>

              {/* Cleanly Aligned Page & Status Row */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-ink-secondary">
                <span className="num-tabular shrink-0">
                  Page {qIndex + 1} of {totalQuestions}
                </span>
                <span className="text-right">
                  {!revealed && selectedIdx !== null
                    ? `Option ${LETTERS[selectedIdx]} selected • Auto-reviews at 0s`
                    : !revealed
                      ? "Tap an option before time runs out"
                      : isCorrectResult
                        ? "Answer verified"
                        : "Tap below to see why"}
                </span>
              </div>
            </div>

            {/* Question Prompt Card — Unique Pastel Color per Question Screen */}
            <div
              className={`animate-fade-up overflow-hidden rounded-3xl border-[1.5px] p-5 shadow-[0_6px_20px_rgba(30,58,138,0.06)] ${pastel.card}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-[12px] font-bold shadow-xs ${pastel.pill}`}
                >
                  Question {qIndex + 1}
                </span>
                <button
                  type="button"
                  onClick={handleBookmarkQuestion}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition active:scale-95 ${
                    bookmarked
                      ? "bg-state-success-bg text-state-success"
                      : "bg-surface/90 text-ink shadow-xs hover:bg-surface"
                  }`}
                >
                  {bookmarked ? (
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

              <h2 className="mt-3.5 min-w-0 wrap-anywhere text-[18px] font-bold leading-relaxed tracking-[-0.01em] text-ink">
                {currentQuestion.prompt}
              </h2>

              {currentQuestion.imageUrl && (
                <div className="mt-3.5 overflow-hidden rounded-2xl border border-black/10 bg-white p-2 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.imageUrl}
                    alt={`Question ${qIndex + 1} illustration`}
                    className="mx-auto max-h-56 w-full rounded-xl object-contain"
                  />
                </div>
              )}
            </div>

            {/* 4 Tappable Answer Options */}
            <div className="space-y-2.5">
              {(currentQuestion.options || []).slice(0, 4).map((opt, idx) => (
                <OptionButton
                  key={idx}
                  index={idx}
                  label={opt}
                  state={getOptionState(idx)}
                  disabled={revealed || isPaused}
                  onClick={() => handleSelectOption(idx)}
                />
              ))}
            </div>

            {/* While waiting for timer after selecting an option, allow instant review if desired */}
            {!revealed && selectedIdx !== null && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#C9D6EE] bg-[#EAF1FD] px-4 py-3 dark:border-[#3B82F6]/35 dark:bg-[#1E3A8A]/25">
                <p className="text-[13px] font-semibold text-ink">
                  Option{" "}
                  <span className="font-extrabold text-[#1E3A8A] dark:text-[#60A5FA]">
                    {LETTERS[selectedIdx]}
                  </span>{" "}
                  locked. Auto-reviewing in <span className="num-tabular font-bold">{secondsLeft}s</span>
                </p>
                <button
                  type="button"
                  onClick={() => evaluateAnswer(selectedIdx, false, secondsLeft)}
                  className="shrink-0 cursor-pointer rounded-full bg-[#1E3A8A] px-3.5 py-2 text-[12px] font-bold text-white transition hover:brightness-110 active:scale-95 dark:bg-[#2563EB]"
                >
                  Review Now
                </button>
              </div>
            )}

            {/* AUTOMATIC REVIEW RESULT BANNER (Correct vs Wrong + Check Correct Answer button) */}
            {revealed && (
              <div
                className={`animate-fade-up rounded-3xl border-[1.5px] p-4 shadow-[0_6px_18px_rgba(15,31,77,0.06)] ${
                  isCorrectResult
                    ? "border-[#22A06B]/45 bg-[#E8F7F0] dark:border-[#4ADE80]/45 dark:bg-[#15803D]/22"
                    : "border-[#E5484D]/45 bg-[#FFF5F5] dark:border-[#F87171]/45 dark:bg-[#DC2626]/22"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {isCorrectResult ? (
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-[#22A06B] dark:text-[#4ADE80]" />
                    ) : (
                      <XCircle className="h-6 w-6 shrink-0 text-[#E5484D] dark:text-[#F87171]" />
                    )}
                    <div>
                      <p className="text-[15px] font-extrabold text-ink">
                        {isCorrectResult
                          ? "Correct Answer!"
                          : selectedIdx === null
                            ? "Time's Up — Wrong Answer"
                            : "Wrong Answer"}
                      </p>
                      <p className="text-[12.5px] font-medium text-ink-secondary">
                        {isCorrectResult
                          ? "Nice work! You got this question right."
                          : "Want to see why it is wrong and what the right answer is?"}
                      </p>
                    </div>
                  </div>

                  {lastEarned > 0 && (
                    <span className="num-tabular inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[12px] font-extrabold text-[#22A06B] shadow-xs dark:text-[#4ADE80]">
                      <Zap className="h-3.5 w-3.5" />+{lastEarned}
                    </span>
                  )}
                </div>

                {/* Action buttons after automatic review */}
                <div className="mt-4 space-y-2.5">
                  {/* Wrong answer -> Prominent "Check Correct Answer" button opening new page */}
                  {!isCorrectResult && (
                    <button
                      type="button"
                      onClick={handleOpenCheckCorrectAnswer}
                      className="flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-5 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(245,110,0,0.3)] transition hover:brightness-95 active:scale-[0.985]"
                    >
                      <BookOpenCheck className="h-5 w-5" />
                      <span>Check Correct Answer</span>
                      <ArrowRight className="h-4.5 w-4.5" />
                    </button>
                  )}

                  {/* Next Question (separate page) or Final Results */}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleNextPage}
                    className={`flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold transition active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                      isCorrectResult
                        ? "bg-linear-to-r from-[#07163B] to-[#122D6E] text-white shadow-[0_6px_18px_rgba(7,22,59,0.3)] dark:from-[#2563EB] dark:to-[#1D4ED8]"
                        : "border-[1.5px] border-[#0A1D4D] bg-surface text-ink hover:bg-subtle dark:border-border-strong"
                    }`}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {qIndex + 1 < totalQuestions
                        ? `Next Question (${qIndex + 2}/${totalQuestions})`
                        : "Finish & View Results"}
                    </span>
                    {!submitting && <ArrowRight className="h-4.5 w-4.5" />}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {/* Pause & Exit Modal — saves exact progress so user can resume from Active Sessions */}
      <Modal
        open={pauseModalOpen}
        onClose={handleResumeQuiz}
        title="Quiz Paused"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-border-subtle bg-subtle/70 p-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF3E6] text-[#FF7A00] dark:bg-[#FF7A00]/20">
              <Pause className="h-6 w-6" />
            </div>
            <p className="mt-2.5 text-[15px] font-extrabold text-ink">
              {session?.title || "Live Quiz"}
            </p>
            <p className="num-tabular mt-1 text-[12.5px] font-semibold text-ink-secondary">
              Question {qIndex + 1} of {totalQuestions} •{" "}
              {revealed ? "Answer reviewed" : `${secondsLeft}s remaining`} • {attempt.score || 0} pts
            </p>
          </div>

          <p className="text-center text-[12.5px] leading-relaxed text-ink-secondary">
            Your timer is frozen and progress is saved. You can resume right now or exit to Home
            and continue anytime from <strong>Active Sessions</strong>.
          </p>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleResumeQuiz}
              className="flex min-h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-5 text-[15px] font-extrabold text-white shadow-[0_6px_18px_rgba(245,110,0,0.3)] transition hover:brightness-95 active:scale-[0.985]"
            >
              <Play className="h-4.5 w-4.5 fill-white" />
              <span>Resume Quiz</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAndExit}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-border-strong bg-surface px-5 text-[14px] font-bold text-ink transition hover:bg-subtle active:scale-[0.985]"
            >
              <Home className="h-4 w-4 text-[#FF7A00]" />
              <span>Save &amp; Exit to Home</span>
            </button>
          </div>
        </div>
      </Modal>
    </MobileShell>
  );
}

function LiveQuizRouter() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";
  const parsedQ = parseInt(searchParams.get("q") || "1", 10);
  const qNum = Number.isNaN(parsedQ) || parsedQ < 1 ? 1 : parsedQ;

  return <QuizQuestionView key={`${code}-${qNum}`} code={code} qNum={qNum} />;
}

/**
 * T4-04: Per-Question Live Quiz Page (/quiz?code=123456&q=1)
 */
export default function LiveQuizPage() {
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
      <LiveQuizRouter />
    </Suspense>
  );
}
