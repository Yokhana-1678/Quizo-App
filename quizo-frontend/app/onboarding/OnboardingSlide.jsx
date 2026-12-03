"use client";

import {
  LeaderboardIllustration,
  LivePollIllustration,
  LiveQuizIllustration,
} from "./OnboardingIllustrations";

/**
 * OnboardingSlide
 * Renders one swipeable slide:
 * - Upper illustration stage (~45% viewport height) with gentle float animation
 * - Bold navy headline with signature orange highlighted word (e.g., "Learn. Play. Excel.")
 * - Clean 2-line muted slate description
 */
export function OnboardingSlide({ slide, index, isActive }) {
  return (
    <section
      aria-label={slide.ariaLabel}
      aria-hidden={!isActive}
      className="flex h-full w-full shrink-0 snap-center flex-col items-center justify-center px-6 text-center select-none"
    >
      {/* Large illustration stage (~44% of screen height) */}
      <div className="relative flex h-[43dvh] min-h-52 max-h-76 w-full items-center justify-center">
        <div className="ob-float relative z-10 flex h-full w-full items-center justify-center px-2">
          {index === 0 && <LiveQuizIllustration />}
          {index === 1 && <LivePollIllustration isActive={isActive} />}
          {index === 2 && <LeaderboardIllustration />}
        </div>
      </div>

      {/* Staggered entrance typography matching the reference layout */}
      <div
        key={`${slide.id}-${isActive ? "active" : "idle"}`}
        className="mt-6 flex flex-col items-center gap-2.5"
      >
        <h1
          className={`text-[29px] font-extrabold leading-[1.15] tracking-tight text-[#0B2252] ${
            isActive ? "ob-stagger-title" : ""
          }`}
        >
          {slide.titlePrefix}
          <span className="text-[#F38416]">{slide.titleAccent}</span>
          {slide.titleSuffix}
        </h1>

        <p
          className={`max-w-75 text-[15.5px] font-medium leading-[1.48] text-[#5B687C] ${
            isActive ? "ob-stagger-desc" : ""
          }`}
        >
          {slide.description}
        </p>
      </div>
    </section>
  );
}
