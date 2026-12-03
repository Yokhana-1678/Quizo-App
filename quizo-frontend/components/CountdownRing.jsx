"use client";

import { AlertTriangle, Clock } from "lucide-react";

/**
 * CountdownRing
 * Animated circular SVG countdown timer.
 * In the final 5 seconds, switches to warning state with pulse, alert icon, and 'Hurry!' text
 * so urgency is unmistakable without relying on color alone.
 */
export function CountdownRing({ secondsLeft = 30, totalSeconds = 30, size = 72 }) {
  const safeTotal = Math.max(1, totalSeconds);
  const clamped = Math.max(0, Math.min(safeTotal, secondsLeft));
  const progress = clamped / safeTotal;
  const isWarning = clamped > 0 && clamped <= 5;
  const isExpired = clamped === 0;

  const strokeWidth = 5.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div
        className={`relative inline-flex items-center justify-center rounded-full ${
          isWarning ? "animate-warn-pulse" : ""
        }`}
        style={{ width: size, height: size }}
        aria-label={`${clamped} seconds remaining${isWarning ? ", hurry" : ""}`}
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--token-border-subtle)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={
              isExpired
                ? "var(--token-error)"
                : isWarning
                  ? "var(--token-warning)"
                  : "var(--token-brand-blue)"
            }
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`num-tabular text-[18px] font-extrabold leading-none ${
              isExpired
                ? "text-state-error"
                : isWarning
                  ? "text-state-warning"
                  : "text-ink"
            }`}
          >
            {clamped}s
          </span>
        </div>
      </div>

      {/* Non-color status pill */}
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
          isExpired
            ? "bg-state-error-bg text-state-error"
            : isWarning
              ? "bg-state-warning-bg text-state-warning"
              : "bg-subtle text-ink-secondary"
        }`}
      >
        {isWarning || isExpired ? (
          <AlertTriangle className="h-3 w-3" />
        ) : (
          <Clock className="h-3 w-3" />
        )}
        {isExpired ? "Time Up" : isWarning ? "Hurry!" : "Timer"}
      </span>
    </div>
  );
}
