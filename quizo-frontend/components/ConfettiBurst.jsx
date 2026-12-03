"use client";

import { useMemo } from "react";

const COLORS = ["#94E200", "#F5820D", "#113B8B", "#22C55E", "#38BDF8"];

/**
 * ConfettiBurst
 * Lightweight CSS confetti celebration for Result & Leaderboard podium reveals.
 */
export function ConfettiBurst({ active = true }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        id: idx,
        left: `${(idx * 4.2 + (idx % 3) * 2) % 96}%`,
        delay: `${(idx % 6) * 110}ms`,
        color: COLORS[idx % COLORS.length],
        size: idx % 2 === 0 ? "h-2.5 w-2.5" : "h-3 w-1.5",
      })),
    []
  );

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-40 mx-auto h-64 max-w-107.5 overflow-hidden"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className={`animate-confetti absolute top-0 rounded-xs ${p.size}`}
          style={{
            left: p.left,
            backgroundColor: p.color,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
