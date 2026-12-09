"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Lightbulb,
  Loader2,
  XCircle,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { TopBar } from "@/components/TopBar";
import { SkeletonSessionCard } from "@/components/Skeleton";
import { EmptyState } from "@/components/EmptyState";
import { bookmarkApi, sessionApi } from "@/lib/api";
import { clearQuizAttempt, getQuizAttempt } from "@/lib/quizAttempt";
import { triggerHaptic } from "@/lib/device";
import { useToast } from "@/components/ToastProvider";

const LETTERS = ["A", "B", "C", "D"];

/**
 * Dedicated "Check Correct Answer" Page (/quiz/review?code=XXXXXX&q=1)
 * Opens when a user answers a question incorrectly and taps "Check Correct Answer".
 * Clearly explains:
 * 1. What the user selected (Wrong Answer)
 * 2. Why their answer is wrong
 * 3. What the correct answer is
 * 4. Why the correct answer is right
 * And proceeds directly to the next separate question page or final results.
 */
function AnswerExplanationContent({ code, qNum }) {
  const router = useRouter();
  const { toast } = useToast();

  const qIndex = qNum - 1;

  const [session, setSession] = useState(null);
  const [attempt, setAttempt] = useState(() => (code ? getQuizAttempt(code) : null));
  const [loading, setLoading] = useState(Boolean(code));
  const [submitting, setSubmitting] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    if (!code) return;
    let active = true;
    sessionApi
      .getSessionByCode(code)
      .then((data) => {
        if (!active) return;
        setSession(data);
        setAttempt(getQuizAttempt(data.code));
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
  }, [code]);

  const currentQuestion = session?.questions?.[qIndex];
  const totalQuestions = session?.questions?.length || 0;
  const answerRecord = attempt?.answersByIndex?.[qIndex] || null;

  const selectedIndex = answerRecord?.selectedIndex ?? null;
  const isUserCorrect = Boolean(answerRecord?.isCorrect);
  const correctIndex = currentQuestion?.correctIndex ?? 0;
  const selectedText =
    selectedIndex !== null && currentQuestion?.options?.[selectedIndex]
      ? currentQuestion.options[selectedIndex]
      : null;
  const correctText = currentQuestion?.options?.[correctIndex] || "";

  const whyWrongText =
    selectedIndex === null
      ? "The timer ran out before an option was selected, so this question was marked incorrect. Watch the top time-limit bar and tap your choice before it hits 0s."
      : currentQuestion?.whyWrong ||
        `Option ${LETTERS[selectedIndex]} ("${selectedText}") does not accurately answer the prompt because it misses or contradicts the core concept required here.`;

  const whyCorrectText =
    currentQuestion?.explanation ||
    `Option ${LETTERS[correctIndex]} ("${correctText}") directly addresses the question and matches the verified takeaway from this quiz.`;

  const handleContinue = async () => {
    if (!session) return;
    triggerHaptic("light");

    if (qIndex + 1 < totalQuestions) {
      router.push(`/quiz?code=${session.code}&q=${qIndex + 2}`);
      return;
    }

    // Last question -> persist full result & open Leaderboard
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
        title: "Could not save results",
        description: "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell>
      <TopBar
        title="Answer Review"
        subtitle={totalQuestions ? `Question ${qIndex + 1} of ${totalQuestions}` : ""}
        onBack={() => router.push(`/quiz?code=${code}&q=${qNum}`)}
      />

      <div className="space-y-4 px-4 pb-10 pt-1">
        {loading ? (
          <div className="space-y-3">
            <SkeletonSessionCard />
            <SkeletonSessionCard />
          </div>
        ) : !currentQuestion ? (
          <EmptyState
            icon={AlertTriangle}
            title="Question Not Found"
            description="Open a quiz session from Home or Create to review answers."
            actionLabel="Back to Home"
            onAction={() => router.push("/home")}
          />
        ) : (
          <>
            {/* Question Prompt Card */}
            <div className="overflow-hidden rounded-3xl border border-border-subtle bg-surface p-5 shadow-[0_4px_16px_rgba(30,58,138,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-brand-orange-soft px-3 py-1 text-[12px] font-bold text-badge-orange-ink">
                  Question {qIndex + 1}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!currentQuestion || bookmarked) return;
                    triggerHaptic("light");
                    try {
                      await bookmarkApi.save({
                        sourceType: "quiz",
                        sessionCode: session?.code || "",
                        sessionTitle: session?.title || "Quiz Review",
                        questionId: currentQuestion.id,
                        prompt: currentQuestion.prompt,
                        imageUrl: currentQuestion.imageUrl || "",
                        options: currentQuestion.options || [],
                        correctIndex: currentQuestion.correctIndex ?? 0,
                        explanation: whyCorrectText,
                        whyWrong: whyWrongText,
                      });
                      setBookmarked(true);
                      toast({
                        title: "Question Saved!",
                        description: "Revisit this tricky question anytime in Saved Questions.",
                        variant: "success",
                      });
                    } catch (err) {
                      toast({ title: "Could not save question", description: err.message, variant: "error" });
                    }
                  }}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-[11.5px] font-bold transition active:scale-95 ${
                    bookmarked
                      ? "bg-state-success-bg text-state-success"
                      : "border border-border-subtle bg-subtle text-ink hover:bg-canvas"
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
                      Save Question
                    </>
                  )}
                </button>
              </div>
              <h2 className="mt-3 min-w-0 wrap-anywhere text-[17px] font-bold leading-relaxed text-ink">
                {currentQuestion.prompt}
              </h2>

              {currentQuestion.imageUrl && (
                <div className="mt-3 overflow-hidden rounded-2xl border border-border-subtle bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.imageUrl}
                    alt={`Question ${qIndex + 1} illustration`}
                    className="mx-auto max-h-52 w-full rounded-xl object-contain"
                  />
                </div>
              )}
            </div>

            {/* 1. Your Answer Card */}
            {isUserCorrect ? (
              <div className="overflow-hidden rounded-3xl border-[1.5px] border-[#86EFAC] bg-[#E8F7F0] p-4.5 dark:border-[#4ADE80]/40 dark:bg-[#15803D]/20">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#22A06B] dark:text-[#4ADE80]" />
                  <h3 className="text-[14px] font-bold uppercase tracking-[0.02em] text-[#15803D] dark:text-[#86EFAC]">
                    Your Answer (Correct)
                  </h3>
                </div>

                <div className="mt-2.5 flex items-center gap-3 rounded-2xl bg-surface/95 px-3.5 py-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#22A06B] text-[13px] font-bold text-white">
                    {selectedIndex !== null ? LETTERS[selectedIndex] : "✓"}
                  </span>
                  <p className="min-w-0 flex-1 wrap-anywhere text-[14.5px] font-semibold text-ink">
                    {selectedText || correctText}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-3xl border-[1.5px] border-[#FECACA] bg-[#FFF5F5] p-4.5 dark:border-[#F87171]/40 dark:bg-[#DC2626]/18">
                  <div className="flex items-center gap-2">
                    <XCircle className="h-5 w-5 shrink-0 text-[#E5484D] dark:text-[#F87171]" />
                    <h3 className="text-[14px] font-bold uppercase tracking-[0.02em] text-[#B91C1C] dark:text-[#FCA5A5]">
                      Your Answer (Wrong)
                    </h3>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3 rounded-2xl bg-surface/95 px-3.5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E5484D] text-[13px] font-bold text-white">
                      {selectedIndex !== null ? LETTERS[selectedIndex] : "!"}
                    </span>
                    <p className="min-w-0 flex-1 wrap-anywhere text-[14.5px] font-semibold text-ink">
                      {selectedText || "No answer selected before time ended"}
                    </p>
                  </div>
                </div>

                {/* 2. Why Your Answer Is Wrong */}
                <div className="overflow-hidden rounded-3xl border-[1.5px] border-[#FED7AA] bg-[#FFF3E6] p-4.5 dark:border-[#FF7A00]/35 dark:bg-[#FF7A00]/16">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-[#F56E00] shadow-xs dark:text-[#FDBA74]">
                      <AlertTriangle className="h-4.5 w-4.5" />
                    </span>
                    <h3 className="text-[15px] font-bold text-ink">
                      Why Your Answer Is Wrong
                    </h3>
                  </div>
                  <p className="mt-2.5 min-w-0 wrap-anywhere text-[14px] font-medium leading-relaxed text-ink-secondary">
                    {whyWrongText}
                  </p>
                </div>
              </>
            )}

            {/* 3. Correct Answer Card */}
            <div className="overflow-hidden rounded-3xl border-[1.5px] border-[#86EFAC] bg-[#E8F7F0] p-4.5 dark:border-[#4ADE80]/40 dark:bg-[#15803D]/20">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#22A06B] dark:text-[#4ADE80]" />
                <h3 className="text-[14px] font-bold uppercase tracking-[0.02em] text-[#15803D] dark:text-[#86EFAC]">
                  Correct Answer
                </h3>
              </div>

              <div className="mt-2.5 flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 shadow-xs">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#22A06B] text-[13px] font-bold text-white">
                  {LETTERS[correctIndex]}
                </span>
                <p className="min-w-0 flex-1 wrap-anywhere text-[15px] font-bold text-ink">
                  {correctText}
                </p>
              </div>
            </div>

            {/* 4. Why This Answer Is Correct */}
            <div className="overflow-hidden rounded-3xl border-[1.5px] border-[#C9D6EE] bg-[#EAF1FD] p-4.5 dark:border-[#3B82F6]/35 dark:bg-[#1E3A8A]/25">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-[#1E3A8A] shadow-xs dark:text-[#60A5FA]">
                  <Lightbulb className="h-4.5 w-4.5" />
                </span>
                <h3 className="text-[15px] font-bold text-ink">
                  Why This Is Correct
                </h3>
              </div>
              <p className="mt-2.5 min-w-0 wrap-anywhere text-[14px] font-medium leading-relaxed text-ink-secondary">
                {whyCorrectText}
              </p>
            </div>

            {/* Continue to Next Question Page or Final Results */}
            <div className="pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={handleContinue}
                className="flex min-h-13.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF8A00] to-[#F56E00] px-6 text-[16px] font-bold text-white shadow-[0_8px_20px_rgba(245,110,0,0.32)] transition hover:brightness-95 active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
                <span>
                  {qIndex + 1 < totalQuestions
                    ? `Next Question (${qIndex + 2}/${totalQuestions})`
                    : "Finish & View Results"}
                </span>
                {!submitting && <ArrowRight className="h-5 w-5" />}
              </button>
            </div>
          </>
        )}
      </div>
    </MobileShell>
  );
}

function QuizReviewRouter() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";
  const parsedQ = parseInt(searchParams.get("q") || "1", 10);
  const qNum = Number.isNaN(parsedQ) || parsedQ < 1 ? 1 : parsedQ;

  return <AnswerExplanationContent key={`${code}-${qNum}`} code={code} qNum={qNum} />;
}

/**
 * Dedicated Check Correct Answer Route (/quiz/review?code=XXXXXX&q=1)
 */
export default function QuizAnswerReviewPage() {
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
      <QuizReviewRouter />
    </Suspense>
  );
}
