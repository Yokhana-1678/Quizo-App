"use client";

/**
 * AuthBackdrop
 * Shared crisp layered ice-blue wave & floating dot vector background
 * used across Splash, Onboarding, Login, Sign Up, and Forgot Password screens.
 */
export function AuthBackdrop() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Top-left layered diagonal waves */}
      <path
        d="M 0 0 H 218 C 180 96 98 158 0 224 Z"
        fill="var(--token-blob-a)"
        opacity="0.92"
      />
      <path
        d="M 0 0 H 124 C 94 50 50 86 0 114 Z"
        fill="var(--token-blob-b)"
        opacity="0.95"
      />

      {/* Top-right sweeping organic curve + nestled circle */}
      <path
        d="M 390 18 C 300 40 256 112 272 198 C 286 262 336 312 390 340 Z"
        fill="var(--token-blob-a)"
        opacity="0.78"
      />
      <path
        d="M 390 172 C 326 210 306 286 334 354 C 350 390 370 412 390 426 Z"
        fill="var(--token-blob-b)"
        opacity="0.68"
      />
      <circle cx="324" cy="154" r="18" fill="var(--token-blob-dot)" />

      {/* Small floating dot upper-left */}
      <circle cx="52" cy="214" r="14" fill="var(--token-blob-dot-soft)" />

      {/* Lower-left soft curve + dot */}
      <path
        d="M 0 550 C 60 562 84 628 48 682 C 32 706 14 718 0 726 Z"
        fill="var(--token-blob-a)"
        opacity="0.82"
      />
      <circle cx="50" cy="728" r="12" fill="var(--token-blob-dot)" />

      {/* Bottom-right layered waves */}
      <path
        d="M 162 844 C 208 748 294 706 390 690 V 844 Z"
        fill="var(--token-blob-a)"
        opacity="0.94"
      />
      <path
        d="M 244 844 C 280 788 332 760 390 748 V 844 Z"
        fill="var(--token-blob-b)"
        opacity="0.96"
      />
    </svg>
  );
}
