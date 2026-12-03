"use client";

/**
 * QuizoBrandIcon
 * Crisp vector version of the official Quizo App Logo (Image 3):
 * Deep midnight navy rounded square, bold pure white Q ring,
 * vibrant orange diagonal tail, and signature golden-yellow dot at top-right.
 */
export function QuizoBrandIcon({ size = 36, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="Quizo logo"
      className={`shrink-0 select-none ${className}`}
    >
      {/* Deep Midnight Navy Rounded-Square App Badge */}
      <rect x="2" y="2" width="116" height="116" rx="28" fill="#0B1E4E" />
      {/* Bold Pure White Q Ring */}
      <circle cx="57" cy="61" r="32" stroke="#FFFFFF" strokeWidth="16" />
      {/* Signature Vibrant Orange Diagonal Tail */}
      <line
        x1="64"
        y1="66"
        x2="89"
        y2="91"
        stroke="#FF7A00"
        strokeWidth="16"
        strokeLinecap="round"
      />
      {/* Signature Golden-Yellow Accent Dot at Top-Right */}
      <circle cx="91" cy="30" r="8.2" fill="#FFC226" />
    </svg>
  );
}
