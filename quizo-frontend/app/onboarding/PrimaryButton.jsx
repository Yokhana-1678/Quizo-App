"use client";

import { ArrowRight } from "lucide-react";

/**
 * PrimaryButton
 * Deep navy pill CTA matching the reference onboarding button ("Next →" / "Get Started →").
 */
export function PrimaryButton({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-13.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-[#102A6B] to-[#07163B] px-6 text-[16px] font-bold text-white shadow-[0_8px_20px_rgba(7,22,59,0.34)] transition duration-150 hover:brightness-105 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A1D4D]"
    >
      <span>{label}</span>
      <ArrowRight className="h-5 w-5 stroke-[2.3]" />
    </button>
  );
}
