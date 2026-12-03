"use client";

import { useId } from "react";
import { QuizoBrandIcon } from "@/components/QuizoBrandIcon";

/**
 * Quizo Brand Logo & Official App Emblem (Image 3)
 * Displays the official deep-navy Q badge with white ring, orange tail & gold dot
 * alongside the crisp Quizo vector wordmark on Splash & Auth screens.
 */
export function QuizoLogo({
  size = "md",
  showEmblem = false,
  showTagline = false,
  showSparks = true,
}) {
  const uid = useId().replace(/:/g, "");
  const orangeGradId = `quizo-orange-${uid}`;

  const sizes = {
    sm: { wordWidth: 118, emblemSize: 64, badgeSize: 34, tagline: "text-[12px]" },
    md: { wordWidth: 174, emblemSize: 96, badgeSize: 44, tagline: "text-[14px]" },
    lg: { wordWidth: 220, emblemSize: 124, badgeSize: 54, tagline: "text-[18px]" },
  };
  const cfg = sizes[size] || sizes.md;

  return (
    <div className="inline-flex flex-col items-center select-none">
      {/* Official Quizo Q App Logo Emblem prominently above on Splash / Auth */}
      {showEmblem && (
        <div className="mb-4 flex items-center justify-center">
          <QuizoBrandIcon
            size={cfg.emblemSize}
            className="drop-shadow-[0_12px_24px_rgba(11,30,78,0.28)]"
          />
        </div>
      )}

      {/* Crisp Custom SVG "Quizo" Wordmark (with compact Q icon when emblem is hidden) */}
      <div className="relative inline-flex items-center gap-2.5 text-brand-ink">
        {!showEmblem && (
          <QuizoBrandIcon size={cfg.badgeSize} className="shadow-[0_6px_16px_rgba(11,30,78,0.2)]" />
        )}
        <svg
          width={cfg.wordWidth}
          viewBox={showSparks ? "0 0 284 78" : "0 0 258 78"}
          fill="none"
          role="img"
          aria-label="Quizo"
          className="h-auto max-w-full overflow-visible"
        >
          <defs>
            <linearGradient id={orangeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFA000" />
              <stop offset="100%" stopColor="#F56E00" />
            </linearGradient>
          </defs>

          {/* Q: bold geometric ring with clean bottom-right gap + orange diagonal bar */}
          <path
            d="M 52 57.5 A 23.5 23.5 0 1 1 62.5 46"
            stroke="currentColor"
            strokeWidth="12.5"
            strokeLinecap="round"
          />
          <line
            x1="46.5"
            y1="44.5"
            x2="65.5"
            y2="64.5"
            stroke={`url(#${orangeGradId})`}
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* u */}
          <path
            d="M 87 28 V 45.5 C 87 55.5 93.8 61.5 103.5 61.5 C 113.2 61.5 120 55.5 120 45.5 V 28 M 120 44 V 60.5"
            stroke="currentColor"
            strokeWidth="11.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* i: deep navy stem + signature round orange dot */}
          <line
            x1="141"
            y1="29"
            x2="141"
            y2="60.5"
            stroke="currentColor"
            strokeWidth="11.5"
            strokeLinecap="round"
          />
          <circle cx="141" cy="12.5" r="6.4" fill={`url(#${orangeGradId})`} />

          {/* z */}
          <path
            d="M 161 29 H 193 L 161 60 H 193"
            stroke="currentColor"
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* o */}
          <ellipse
            cx="228"
            cy="44.5"
            rx="17.5"
            ry="16.8"
            stroke="currentColor"
            strokeWidth="11.5"
          />

          {/* Optional burst lines next to wordmark */}
          {showSparks && (
            <g stroke={`url(#${orangeGradId})`} strokeWidth="4.5" strokeLinecap="round">
              <line x1="256" y1="18" x2="261" y2="7" />
              <line x1="264" y1="25" x2="275" y2="17" />
              <line x1="267" y1="35" x2="279" y2="35" />
            </g>
          )}
        </svg>
      </div>

      {showTagline && (
        <p className={`mt-2.5 font-semibold tracking-[-0.01em] text-brand-ink-soft ${cfg.tagline}`}>
          Learn. Play. Excel.
        </p>
      )}
    </div>
  );
}
