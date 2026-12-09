"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Lock,
  Play,
  Sparkles,
  Swords,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { Card } from "@/components/Card";
import { OptionButton } from "@/components/OptionButton";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { useToast } from "@/components/ToastProvider";
import { bookmarkApi, dailyChallengeApi } from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

const BADGE_ICONS = {
  sparkles: Sparkles,
  target: Target,
  crown: Crown,
  flame: Flame,
  trophy: Trophy,
  swords: Swords,
};

const BADGE_STYLES = {
  orange:
    "bg-[#FFF3E6] text-[#F56E00] border-[#FED7AA] dark:bg-[#FF7A00]/18 dark:text-[#FDBA74] dark:border-[#FF7A00]/35",
  blue: "bg-[#EAF1FD] text-[#1E3A8A] border-[#C9D6EE] dark:bg-[#2563EB]/20 dark:text-[#93C5FD] dark:border-[#60A5FA]/35",
  gold: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D] dark:border-[#FBBF24]/35",
  coral:
    "bg-[#FFF1F2] text-[#E11D48] border-[#FECDD3] dark:bg-[#F43F5E]/20 dark:text-[#FDA4AF] dark:border-[#FB7185]/35",
  purple:
    "bg-[#F3EEFF] text-[#6D28D9] border-[#DDD6FE] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/35",
  emerald:
    "bg-[#E8F7F0] text-[#15803D] border-[#86EFAC] dark:bg-[#16A34A]/20 dark:text-[#86EFAC] dark:border-[#4ADE80]/35",
};

function getTimeUntilNextUtcDay() {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export default function DailyChallengePage() {
  const router = useRouter();
  const { toast } = useToast();

  const [challenge, setChallenge] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState("intro"); // "intro" | "playing" | "result"
  const [qIndex, setQIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [savedPrompts, setSavedPrompts] = useState({});
  const [countdown, setCountdown] = useState("");

  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError("");
    setReloadTick((n) => n + 1);
  };

  useEffect(() => {
    let active = true;
    dailyChallengeApi
      .getToday()
      .then((data) => {
        if (!active) return;
        setChallenge(data);
        setCountdown(getTimeUntilNextUtcDay());
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || "Could not load today's Daily Challenge.");
        toast({
          title: "Could not load Daily Challenge",
          description: err?.message,
          variant: "error",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const timer = setInterval(() => {
      setCountdown(getTimeUntilNextUtcDay());
    }, 1000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [toast, reloadTick]);

  const questions = challenge?.questions || [];
  const currentQ = questions[qIndex];
  const unlockedSet = new Set(resultData?.unlockedBadgeIds || challenge?.unlockedBadgeIds || []);
  const badgeCatalog = resultData?.badgeCatalog || challenge?.badgeCatalog || [];

  const handleStart = () => {
    triggerHaptic("medium");
    setPhase("playing");
    setQIndex(0);
    setSelectedIdx(null);
    setRevealed(false);
    setScore(0);
    setCorrectCount(0);
    setAnswers([]);
  };

  const handleSelectOption = (idx) => {
    if (revealed || !currentQ) return;
    setSelectedIdx(idx);
    setRevealed(true);

    const isCorrect = idx === currentQ.correctIndex;
    const earned = isCorrect ? 100 : 0;
    if (isCorrect) {
      playSound("correct");
      triggerHaptic("success");
      setScore((s) => s + earned);
      setCorrectCount((c) => c + 1);
    } else {
      playSound("incorrect");
      triggerHaptic("error");
    }

    setAnswers((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        prompt: currentQ.prompt,
        selectedIndex: idx,
        correctIndex: currentQ.correctIndex,
        isCorrect,
        earned,
      },
    ]);
  };

  const handleBookmarkCurrent = async () => {
    if (!currentQ || savedPrompts[currentQ.prompt]) return;
    triggerHaptic("light");
    try {
      await bookmarkApi.save({
        sourceType: "daily",
        sessionCode: challenge?.date || "",
        sessionTitle: challenge?.title || "Daily Challenge",
        questionId: currentQ.id,
        prompt: currentQ.prompt,
        options: currentQ.options,
        correctIndex: currentQ.correctIndex,
        explanation: currentQ.explanation || "",
        whyWrong: currentQ.whyWrong || "",
      });
      setSavedPrompts((prev) => ({ ...prev, [currentQ.prompt]: true }));
      toast({
        title: "Question Bookmarked",
        description: "Revisit this question anytime in Saved Questions.",
        variant: "success",
      });
    } catch (err) {
      toast({ title: "Could not save question", description: err.message, variant: "error" });
    }
  };

  const handleNext = async () => {
    triggerHaptic("light");
    if (qIndex + 1 < questions.length) {
      setQIndex((i) => i + 1);
      setSelectedIdx(null);
      setRevealed(false);
      return;
    }

    setSubmitting(true);
    try {
      const totalQuestions = questions.length;
      const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
      const submitted = await dailyChallengeApi.submit({
        score,
        accuracy,
        correctCount,
        totalQuestions,
        answers,
      });
      setResultData(submitted);
      setPhase("result");
      playSound("complete");
      triggerHaptic("success");
    } catch (err) {
      toast({ title: "Could not submit challenge", description: err.message, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const getOptionState = (idx) => {
    if (!revealed) return selectedIdx === idx ? "selected" : "idle";
    if (idx === currentQ?.correctIndex) return "correct";
    if (idx === selectedIdx && idx !== currentQ?.correctIndex) return "incorrect";
    return "disabled";
  };

  return (
    <MobileShell showNav>
      <TopBar
        title="Daily Challenge"
        subtitle={challenge?.date ? `Challenge • ${challenge.date}` : "One new challenge every day"}
        onBack={() => router.push("/home")}
        rightSlot={
          <span className="num-tabular inline-flex items-center gap-1 rounded-full bg-[#FFF3E6] px-2.5 py-1 text-[11.5px] font-extrabold text-[#F56E00] dark:bg-[#FF7A00]/20 dark:text-[#FDBA74]">
            <Flame className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]" />
            {resultData?.streakDays ?? challenge?.streak?.currentStreakDays ?? 0}d
          </span>
        }
      />

      <ConfettiBurst active={phase === "result"} />

      <div className="space-y-4 px-4 pb-8 pt-2">
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : !challenge ? (
          <EmptyState
            icon={Sparkles}
            title="Daily Challenge Unavailable"
            description={loadError || "Could not reach the Quizo server. Please try again."}
            actionLabel="Retry"
            onAction={handleRetryLoad}
          />
        ) : phase === "intro" ? (
          <>
            {/* Hero Spotlight Banner */}
            <div className="animate-fade-up overflow-hidden rounded-3xl bg-linear-to-br from-[#0A1D4D] via-[#122D6E] to-[#1E3A8A] p-5 text-white shadow-[0_12px_28px_rgba(10,29,77,0.22)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#FFD166]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {challenge.theme}
                </span>
                <span className="num-tabular inline-flex items-center gap-1 rounded-full bg-[#FF7A00] px-2.5 py-1 text-[11px] font-extrabold text-white">
                  +{challenge.bonusPoints} Bonus Pts
                </span>
              </div>

              <h1 className="mt-3 text-[22px] font-extrabold leading-tight tracking-[-0.02em]">
                {challenge.title}
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-white/80">
                Complete today&apos;s {questions.length}-question challenge to grow your streak,
                earn bonus points, and unlock completion badges.
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
                <div>
                  <p className="num-tabular text-[18px] font-extrabold text-[#FFB866]">
                    {challenge.streak?.currentStreakDays || 0}d
                  </p>
                  <p className="text-[10.5px] font-medium text-white/75">Daily Streak</p>
                </div>
                <div className="border-x border-white/15">
                  <p className="num-tabular text-[18px] font-extrabold text-white">
                    {challenge.bonusPointsBalance || 0}
                  </p>
                  <p className="text-[10.5px] font-medium text-white/75">Bonus Pts</p>
                </div>
                <div>
                  <p className="num-tabular text-[18px] font-extrabold text-[#4ADE80]">
                    {unlockedSet.size}/{badgeCatalog.length}
                  </p>
                  <p className="text-[10.5px] font-medium text-white/75">Badges</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-[11.5px] font-semibold text-white/80">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#FFB866]" />
                  Next new challenge in
                </span>
                <span className="num-tabular rounded-full bg-white/12 px-2.5 py-0.5 font-bold text-white">
                  {countdown || "24:00:00"}
                </span>
              </div>

              <button
                type="button"
                onClick={handleStart}
                className="mt-4 flex min-h-12.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-5 text-[15px] font-extrabold text-white shadow-[0_8px_20px_rgba(255,122,0,0.38)] transition hover:brightness-95 active:scale-[0.985]"
              >
                <Play className="h-4.5 w-4.5 fill-white" />
                <span>
                  {challenge.completedToday ? "Replay Today's Challenge" : "Start Today's Challenge"}
                </span>
              </button>
            </div>

            {challenge.completedToday && challenge.completion && (
              <Card tint="mint" padding="md" className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                  <div>
                    <p className="text-[13.5px] font-extrabold text-ink">
                      Today&apos;s Challenge Completed!
                    </p>
                    <p className="num-tabular text-[12px] font-medium text-ink-secondary">
                      Best Score: {challenge.completion.score} pts • {challenge.completion.accuracy}% accuracy • +{challenge.completion.bonusPoints} bonus
                    </p>
                  </div>
                </div>
              </Card>
            )}

            {/* Completion Badges Showcase */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[17px] font-extrabold text-ink">
                  <Award className="h-5 w-5 text-[#FF7A00]" />
                  Challenge Badges
                </h2>
                <span className="num-tabular text-[12px] font-bold text-ink-secondary">
                  {unlockedSet.size} of {badgeCatalog.length} unlocked
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {badgeCatalog.map((badge) => {
                  const unlocked = unlockedSet.has(badge.id);
                  const Icon = BADGE_ICONS[badge.icon] || Award;
                  const tone = BADGE_STYLES[badge.color] || BADGE_STYLES.orange;

                  return (
                    <div
                      key={badge.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        unlocked
                          ? `${tone} shadow-xs`
                          : "border-border-subtle bg-surface/80 opacity-75"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                            unlocked ? "bg-surface/90 shadow-xs" : "bg-subtle text-ink-muted"
                          }`}
                        >
                          {unlocked ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider">
                          {unlocked ? "Unlocked" : "Locked"}
                        </span>
                      </div>
                      <p className="mt-2.5 text-[13.5px] font-extrabold text-ink">
                        {badge.name}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                        {badge.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : phase === "playing" && currentQ ? (
          <>
            {/* Progress Row */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
              <div className="mb-2 flex items-center justify-between text-[12.5px] font-bold text-ink">
                <span className="num-tabular">
                  Question {qIndex + 1} of {questions.length}
                </span>
                <span className="num-tabular text-[#FF7A00]">{score} pts</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAF1FD] dark:bg-subtle">
                <div
                  style={{ width: `${((qIndex + 1) / questions.length) * 100}%` }}
                  className="h-full rounded-full bg-linear-to-r from-[#0A1D4D] to-[#FF7A00] transition-all duration-300 dark:from-[#3B82F6] dark:to-[#FF7A00]"
                />
              </div>
            </div>

            {/* Question Card + Save/Bookmark Toggle */}
            <div className="animate-fade-up rounded-3xl border border-[#DCE8FB] bg-[#FFF8F0] p-5 shadow-card dark:border-[#FF7A00]/30 dark:bg-[#1E1A18]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-[#FF7A00] px-3 py-1 text-[11.5px] font-bold text-white">
                  Daily Q{qIndex + 1}
                </span>

                <button
                  type="button"
                  onClick={handleBookmarkCurrent}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition active:scale-95 ${
                    savedPrompts[currentQ.prompt]
                      ? "bg-[#E8F7F0] text-[#15803D] dark:bg-[#15803D]/25 dark:text-[#4ADE80]"
                      : "border border-border-subtle bg-surface text-ink hover:bg-subtle"
                  }`}
                >
                  {savedPrompts[currentQ.prompt] ? (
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

              <h2 className="mt-3.5 text-[17.5px] font-extrabold leading-relaxed text-ink">
                {currentQ.prompt}
              </h2>
            </div>

            {/* 4 Options */}
            <div className="space-y-2.5">
              {(currentQ.options || []).map((opt, idx) => (
                <OptionButton
                  key={idx}
                  index={idx}
                  label={opt}
                  state={getOptionState(idx)}
                  disabled={revealed}
                  onClick={() => handleSelectOption(idx)}
                />
              ))}
            </div>

            {/* Feedback & Next */}
            {revealed && (
              <div className="animate-fade-up space-y-3">
                <div
                  className={`rounded-2xl border p-4 ${
                    selectedIdx === currentQ.correctIndex
                      ? "border-[#86EFAC] bg-[#E8F7F0] dark:border-[#4ADE80]/40 dark:bg-[#15803D]/20"
                      : "border-[#FECACA] bg-[#FFF5F5] dark:border-[#F87171]/40 dark:bg-[#DC2626]/20"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {selectedIdx === currentQ.correctIndex ? (
                      <CheckCircle2 className="h-5 w-5 text-[#15803D] dark:text-[#4ADE80]" />
                    ) : (
                      <XCircle className="h-5 w-5 text-[#E5484D] dark:text-[#F87171]" />
                    )}
                    <p className="text-[14px] font-extrabold text-ink">
                      {selectedIdx === currentQ.correctIndex ? "Correct! +100 pts" : "Incorrect"}
                    </p>
                  </div>
                  {currentQ.explanation && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
                      {currentQ.explanation}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleNext}
                  className="flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#0A1D4D] to-[#1E3A8A] px-6 text-[15px] font-extrabold text-white shadow-card transition active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 dark:from-[#2563EB] dark:to-[#1D4ED8]"
                >
                  <span>
                    {submitting
                      ? "Saving Rewards..."
                      : qIndex + 1 < questions.length
                        ? `Next Question (${qIndex + 2}/${questions.length})`
                        : "Finish & Claim Bonus Points"}
                  </span>
                  <ArrowRight className="h-4.5 w-4.5" />
                </button>
              </div>
            )}
          </>
        ) : (
          /* Result & Bonus Celebration Screen */
          <div className="animate-fade-up space-y-4">
            <div className="rounded-3xl bg-linear-to-br from-[#0A1D4D] to-[#1E3A8A] p-5 text-white shadow-card">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF7A00] px-3 py-1 text-[11px] font-extrabold">
                <Trophy className="h-3.5 w-3.5" />
                Daily Challenge Complete
              </span>
              <h2 className="mt-3 text-[22px] font-extrabold">{resultData?.title}</h2>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
                <div>
                  <p className="num-tabular text-[20px] font-extrabold text-[#FFB866]">
                    +{resultData?.bonusPoints || 0}
                  </p>
                  <p className="text-[10.5px] text-white/75">Bonus Pts</p>
                </div>
                <div className="border-x border-white/15">
                  <p className="num-tabular text-[20px] font-extrabold text-[#4ADE80]">
                    {resultData?.accuracy || 0}%
                  </p>
                  <p className="text-[10.5px] text-white/75">Accuracy</p>
                </div>
                <div>
                  <p className="num-tabular text-[20px] font-extrabold text-white">
                    {resultData?.streakDays || 1}d
                  </p>
                  <p className="text-[10.5px] text-white/75">Streak</p>
                </div>
              </div>

              {resultData?.bonusBreakdown && (
                <div className="mt-3 flex flex-wrap justify-between gap-2 rounded-xl bg-white/8 px-3 py-2 text-[11.5px] text-white/85">
                  <span>Base: +{resultData.bonusBreakdown.baseBonus}</span>
                  <span>Accuracy: +{resultData.bonusBreakdown.accuracyBonus}</span>
                  <span>Streak: +{resultData.bonusBreakdown.streakBonus}</span>
                </div>
              )}
            </div>

            {resultData?.newlyUnlockedBadgeIds?.length > 0 && (
              <Card tint="amber" padding="md" className="space-y-2">
                <p className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
                  <Sparkles className="h-4.5 w-4.5 text-[#FF7A00]" />
                  New Badge Unlocked!
                </p>
                <div className="flex flex-wrap gap-2">
                  {resultData.newlyUnlockedBadgeIds.map((bid) => {
                    const b = badgeCatalog.find((x) => x.id === bid);
                    if (!b) return null;
                    return (
                      <span
                        key={bid}
                        className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-ink shadow-xs"
                      >
                        <Award className="h-4 w-4 text-[#FF7A00]" />
                        {b.name}
                      </span>
                    );
                  })}
                </div>
              </Card>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => router.push("/saved")}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface px-4 text-[13.5px] font-bold text-ink shadow-xs"
              >
                <Bookmark className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
                Saved Qs
              </button>
              <button
                type="button"
                onClick={() => router.push("/home")}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[13.5px] font-extrabold text-white shadow-card"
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
