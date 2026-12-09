"use client";

/**
 * ProgressDots
 * Displays 3 slide indicators matching the crisp navy active dot/pill & pale blue inactive dots.
 */
export function ProgressDots({ total, activeIndex, onSelect }) {
  return (
    <div
      role="tablist"
      aria-label="Onboarding progress"
      className="flex items-center justify-center gap-1"
    >
      {Array.from({ length: total }, (_, idx) => {
        const active = idx === activeIndex;
        return (
          <button
            key={idx}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={`Go to slide ${idx + 1} of ${total}`}
            onClick={() => onSelect(idx)}
            className="flex min-h-11 min-w-7 cursor-pointer items-center justify-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3278]"
          >
            <span
              className={`block h-2.5 rounded-full transition-all duration-300 ease-out ${
                active ? "w-6 bg-[#0A1D4D] dark:bg-[#FF7A00]" : "w-2.5 bg-[#D5E1F2] dark:bg-[#2F3A56]"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
