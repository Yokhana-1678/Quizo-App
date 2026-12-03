"use client";

import { useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { triggerHaptic } from "@/lib/device";
import { useSideNav } from "@/components/MobileShell";
import { QuizoBrandIcon } from "@/components/QuizoBrandIcon";

/**
 * AppHeader
 * Unified top brand header used across Quizo screens.
 * - Generous top spacing so the header sits comfortably below mobile status bars / notches.
 * - Cleanly left-aligned Quizo wordmark (aligned beside the menu/back button when present).
 * - Perfectly vertically centered left & right action slots.
 */
export function AppHeader({
  leftSlot = null,
  rightSlot = null,
  showBack = false,
  showMenu = false,
  onBack,
  transparent = false,
  sticky = true,
  className = "",
}) {
  const router = useRouter();
  const { openDrawer, hasDrawer } = useSideNav();
  const uid = useId().replace(/:/g, "");
  const orangeId = `app-hdr-orange-${uid}`;
  const renderMenuBtn = !leftSlot && !showBack && (showMenu || hasDrawer);

  const handleBack = () => {
    triggerHaptic("light");
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <header
      className={`${sticky ? "sticky top-0 z-30" : "relative z-20"} flex items-center justify-between gap-3 px-4 pb-3 pt-[max(calc(env(safe-area-inset-top)+14px),20px)] ${
        transparent
          ? "bg-transparent"
          : "border-b border-[#E3E8F2]/80 bg-[#F7F5EF]/95 backdrop-blur-md dark:border-border-subtle dark:bg-[#0D111C]/95"
      } ${className}`}
    >
      {/* Left group: optional menu/back button + left-aligned Quizo Wordmark */}
      <div className="flex min-w-0 items-center gap-3">
        {leftSlot ? (
          <div className="shrink-0">{leftSlot}</div>
        ) : showBack ? (
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[#C9D6EE] bg-white text-[#0A1D4D] shadow-[0_2px_8px_rgba(10,29,77,0.08)] transition duration-150 hover:border-[#93B0E6] active:scale-95 dark:border-border-strong dark:bg-surface dark:text-ink dark:hover:border-[#60A5FA]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : renderMenuBtn ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              openDrawer();
            }}
            aria-label="Open Quizo Dashboard Navigation"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-border-subtle bg-surface text-ink shadow-card transition hover:border-[#C9D6EE] active:scale-95"
          >
            <LayoutGrid className="h-5 w-5" />
          </button>
        ) : null}

        {/* Left-Aligned Quizo Brand Mark + Wordmark */}
        <Link
          href="/home"
          aria-label="Quizo Home"
          className="flex shrink-0 items-center gap-2 select-none text-[#0A1D4D] dark:text-white"
        >
          <QuizoBrandIcon size={28} className="rounded-lg shadow-xs" />
          <svg
            width="76"
            viewBox="0 0 258 78"
            fill="none"
            role="img"
            aria-label="Quizo"
            className="block h-auto overflow-visible"
          >
            <defs>
              <linearGradient id={orangeId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>

            {/* Q ring + signature orange diagonal bar */}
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
              stroke={`url(#${orangeId})`}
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

            {/* i + signature orange dot */}
            <line
              x1="141"
              y1="29"
              x2="141"
              y2="60.5"
              stroke="currentColor"
              strokeWidth="11.5"
              strokeLinecap="round"
            />
            <circle cx="141" cy="12.5" r="6.6" fill={`url(#${orangeId})`} />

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
          </svg>
        </Link>
      </div>

      {/* Right slot (bell, badge, Home/Exit, etc.) */}
      <div className="flex shrink-0 items-center justify-end">{rightSlot}</div>
    </header>
  );
}
