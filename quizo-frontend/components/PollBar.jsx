"use client";

import { CheckCircle2 } from "lucide-react";

/**
 * PollBar
 * Animated live percentage bar for audience poll results.
 * Uses Green for high/leading ratings, contrasting Amber-Orange for medium ratings,
 * and neutral subtle fill for lower ratings.
 */
export function PollBar({ label, votes = 0, totalVotes = 0, isUserChoice = false, isLeading = false }) {
  const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
  const isHigh = isLeading || pct >= 50;
  const isMedium = !isHigh && pct >= 20;

  const fillClass = isHigh
    ? "bg-poll-lead-bg"
    : isMedium
      ? "bg-poll-medium-bg"
      : "bg-subtle";

  const pctClass = isHigh
    ? "text-state-success"
    : isMedium
      ? "text-badge-orange-ink"
      : "text-ink";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-surface p-3.5 transition duration-200 ${
        isUserChoice ? "border-2 border-choice-active-border" : "border-border-subtle"
      }`}
    >
      {/* Animated Fill Layer */}
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 transition-all duration-500 ease-out ${fillClass}`}
        style={{ width: `${pct}%` }}
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-ink">{label}</span>
            {isUserChoice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-state-success px-2 py-0.5 text-[10px] font-bold text-white">
                <CheckCircle2 className="h-3 w-3" />
                Your Vote
              </span>
            )}
          </div>
          <p className="num-tabular mt-0.5 text-[12px] text-ink-secondary">
            {votes} {votes === 1 ? "vote" : "votes"}
          </p>
        </div>

        <span className={`num-tabular shrink-0 text-[16px] font-extrabold ${pctClass}`}>
          {pct}%
        </span>
      </div>
    </div>
  );
}
