"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { triggerHaptic } from "@/lib/device";
import { OnboardingSlide } from "./OnboardingSlide";
import { ProgressDots } from "./ProgressDots";
import { PrimaryButton } from "./PrimaryButton";
import "./onboarding.css";

// 3 cohesive onboarding slides (Slide 1 matches the uploaded reference screen)
const ONBOARDING_SLIDES = [
  {
    id: "learn-play-excel",
    ariaLabel: "Learn. Play. Excel.",
    titlePrefix: "Learn. ",
    titleAccent: "Play.",
    titleSuffix: " Excel.",
    description: "Take quizzes, test your knowledge and track your progress.",
  },
  {
    id: "live-polls",
    ariaLabel: "Vote in Live Polls",
    titlePrefix: "Vote in ",
    titleAccent: "Live",
    titleSuffix: " Polls.",
    description: "Join rooms with a 6-digit code and watch real-time audience results.",
  },
  {
    id: "leaderboard",
    ariaLabel: "Climb the Leaderboard",
    titlePrefix: "Climb the ",
    titleAccent: "Top.",
    titleSuffix: "",
    description: "Build answer streaks, earn speed bonuses, and celebrate on the podium.",
  },
];

// Safely save onboarding completion in localStorage
function markOnboardingSeen() {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("quizo_onboarded_v1", "true");
      window.localStorage.setItem("quizo_onboarding_seen", "true");
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

/** Crisp white backdrop with soft pale-blue corner curves matching the reference image */
function OnboardingWaves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Top-left soft sweeping wave */}
      <path d="M 0 0 H 212 C 176 92 102 152 0 202 Z" fill="var(--token-blob-a)" />
      <path d="M 0 0 H 116 C 90 48 48 80 0 104 Z" fill="var(--token-blob-b)" opacity="0.8" />

      {/* Upper-right soft circular curve */}
      <circle cx="386" cy="134" r="56" fill="var(--token-blob-a)" />

      {/* Lower-left soft corner curve */}
      <path d="M 0 704 C 46 720 68 776 66 844 H 0 Z" fill="var(--token-blob-a)" />

      {/* Lower-right soft corner curve */}
      <path d="M 390 668 C 344 688 326 756 322 844 H 390 Z" fill="var(--token-blob-a)" />
      <path d="M 390 738 C 364 756 352 796 350 844 H 390 Z" fill="var(--token-blob-b)" opacity="0.85" />
    </svg>
  );
}

/**
 * C-02: Onboarding Screen (matching the clean white-canvas reference design)
 * - Strict 100dvh, zero vertical scroll, safe-area padding
 * - Centered bold Quizo wordmark + discreet top-right Skip button
 * - Swipeable & draggable 3-slide carousel starting with "Learn. Play. Excel."
 */
export default function OnboardingPage() {
  const router = useRouter();
  const trackRef = useRef(null);
  const dragState = useRef({ active: false, startX: 0, startScroll: 0 });

  const [activeIndex, setActiveIndex] = useState(0);
  const isLastSlide = activeIndex === ONBOARDING_SLIDES.length - 1;

  const handleComplete = () => {
    triggerHaptic("medium");
    markOnboardingSeen();
    router.push("/auth?tab=login");
  };

  const goToSlide = (targetIndex) => {
    const clamped = Math.max(0, Math.min(ONBOARDING_SLIDES.length - 1, targetIndex));
    setActiveIndex(clamped);
    triggerHaptic("light");

    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: clamped * trackRef.current.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const handleScroll = () => {
    if (!trackRef.current) return;
    const width = trackRef.current.clientWidth || 1;
    const nextIdx = Math.round(trackRef.current.scrollLeft / width);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < ONBOARDING_SLIDES.length) {
      setActiveIndex(nextIdx);
    }
  };

  const handleMouseDown = (e) => {
    if (!trackRef.current) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startScroll: trackRef.current.scrollLeft,
    };
  };

  const handleMouseMove = (e) => {
    if (!dragState.current.active || !trackRef.current) return;
    const delta = dragState.current.startX - e.clientX;
    trackRef.current.scrollLeft = dragState.current.startScroll + delta;
  };

  const handleMouseEnd = () => {
    if (!dragState.current.active || !trackRef.current) return;
    dragState.current.active = false;
    const width = trackRef.current.clientWidth || 1;
    const snapped = Math.round(trackRef.current.scrollLeft / width);
    goToSlide(snapped);
  };

  return (
    <div className="flex h-dvh w-full justify-center overflow-hidden bg-frame-backdrop">
      <div className="relative flex h-dvh w-full max-w-107.5 flex-col justify-between overflow-hidden bg-surface text-ink sm:border-x sm:border-border-subtle sm:shadow-float">
        <OnboardingWaves />

        {/* Top Bar: Reusable AppHeader with left-aligned Quizo Wordmark & right Skip button */}
        <AppHeader
          transparent
          sticky={false}
          rightSlot={
            <button
              type="button"
              onClick={handleComplete}
              className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center rounded-full px-3 text-[14px] font-semibold text-ink-secondary transition hover:text-ink active:scale-95"
            >
              Skip
            </button>
          }
        />

        {/* Middle Swipeable & Draggable Carousel */}
        <div
          ref={trackRef}
          onScroll={handleScroll}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseEnd}
          onMouseLeave={handleMouseEnd}
          className="no-scrollbar relative z-10 flex min-h-0 flex-1 cursor-grab snap-x snap-mandatory overflow-x-auto overflow-y-hidden active:cursor-grabbing"
        >
          {ONBOARDING_SLIDES.map((slide, idx) => (
            <OnboardingSlide
              key={slide.id}
              slide={slide}
              index={idx}
              isActive={idx === activeIndex}
            />
          ))}
        </div>

        {/* Bottom Controls: Progress Dots + Deep Navy Pill CTA */}
        <footer className="relative z-10 flex flex-col items-center gap-4 px-7 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <ProgressDots
            total={ONBOARDING_SLIDES.length}
            activeIndex={activeIndex}
            onSelect={goToSlide}
          />

          <PrimaryButton
            label={isLastSlide ? "Get Started" : "Next"}
            onClick={() => (isLastSlide ? handleComplete() : goToSlide(activeIndex + 1))}
          />
        </footer>
      </div>
    </div>
  );
}
