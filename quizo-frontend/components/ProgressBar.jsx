"use client";

/**
 * ProgressBar
 * Linear progress indicator for quiz question steps and splash loading.
 */
export function ProgressBar({ value = 0, max = 100, tone = "navy", className = "" }) {
  const pct = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0));

  const fills = {
    navy: "bg-brand-blue",
    lime: "bg-[#0A1D4D] dark:bg-[#3B82F6]",
    orange: "bg-[#F5820D]",
  };

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 w-full overflow-hidden rounded-full bg-subtle ${className}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ease-out ${
          fills[tone] || fills.navy
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
