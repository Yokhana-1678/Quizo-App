"use client";

import { Check, CheckCircle2, XCircle } from "lucide-react";
import { triggerHaptic } from "@/lib/device";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * OptionButton
 * Accessible Quiz/Poll option card with clean alignment and strict word-wrapping
 * so long options or filenames never overflow horizontally on small phones.
 */
export function OptionButton({
  index = 0,
  label,
  state = "idle",
  disabled = false,
  onClick,
}) {
  const letter = LETTERS[index] || String(index + 1);

  const stateConfig = {
    idle: {
      card: "border border-[#D9E2F0] bg-white hover:border-[#93B0E6] dark:border-border-subtle dark:bg-surface dark:hover:border-[#60A5FA]",
      badge: "bg-[#F1F5FC] text-[#1E3A8A] dark:bg-[#1E2B4A] dark:text-[#93C5FD]",
      statusText: "",
      statusBadge: "",
      Icon: null,
    },
    selected: {
      card: "border-2 border-[#0A1D4D] bg-[#EAF1FD] dark:border-[#60A5FA] dark:bg-[#1E3A8A]/35",
      badge: "bg-[#0A1D4D] text-white dark:bg-[#3B82F6]",
      statusText: "Selected",
      statusBadge: "bg-[#0A1D4D] text-white dark:bg-[#3B82F6]",
      Icon: Check,
    },
    correct: {
      card: "border-2 border-[#22A06B] bg-[#E8F7F0] dark:border-[#4ADE80] dark:bg-[#15803D]/25",
      badge: "bg-[#22A06B] text-white",
      statusText: "Correct",
      statusBadge: "bg-[#22A06B] text-white",
      Icon: CheckCircle2,
    },
    incorrect: {
      card: "border-2 border-dashed border-[#E5484D] bg-[#FFF5F5] dark:border-[#F87171] dark:bg-[#DC2626]/22",
      badge: "bg-[#E5484D] text-white",
      statusText: "Wrong",
      statusBadge: "bg-[#E5484D] text-white",
      Icon: XCircle,
    },
    disabled: {
      card: "border border-[#E3E8F2] bg-white/80 opacity-65 dark:border-border-subtle dark:bg-surface/70",
      badge: "bg-[#F1F5F9] text-[#64748B] dark:bg-subtle dark:text-ink-muted",
      statusText: "",
      statusBadge: "",
      Icon: null,
    },
  };

  const cfg = stateConfig[state] || stateConfig.idle;
  const StatusIcon = cfg.Icon;

  const handlePress = () => {
    if (disabled) return;
    triggerHaptic("light");
    onClick?.();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handlePress}
      className={`flex min-h-14.5 w-full items-center justify-between gap-3 overflow-hidden rounded-2xl px-3.5 py-3 text-left shadow-[0_2px_8px_rgba(30,58,138,0.04)] transition duration-150 active:scale-[0.985] ${
        disabled ? "cursor-default" : "cursor-pointer"
      } ${cfg.card}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold ${cfg.badge}`}
        >
          {letter}
        </span>
        <span className="min-w-0 flex-1 wrap-anywhere text-[14px] font-semibold leading-snug text-ink">
          {label}
        </span>
      </div>

      {cfg.statusText && StatusIcon && (
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${cfg.statusBadge}`}
        >
          <StatusIcon className="h-3.5 w-3.5" />
          {cfg.statusText}
        </span>
      )}
    </button>
  );
}
