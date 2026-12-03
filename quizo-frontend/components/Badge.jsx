"use client";

/**
 * Badge
 * Compact pill label for session types (Quiz/Poll), live indicators, and ranks.
 */
export function Badge({ children, variant = "neutral", dot = false, className = "" }) {
  const variants = {
    neutral: "bg-subtle text-ink-secondary",
    lime: "bg-brand-lime-soft text-badge-lime-ink",
    navy: "bg-badge-navy-bg text-badge-navy-ink",
    orange: "bg-brand-orange-soft text-badge-orange-ink",
    success: "bg-state-success-bg text-state-success",
    error: "bg-state-error-bg text-state-error",
    warning: "bg-state-warning-bg text-state-warning",
    info: "bg-state-info-bg text-state-info",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ${
        variants[variant] || variants.neutral
      } ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
