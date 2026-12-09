"use client";

import { Loader2 } from "lucide-react";
import { triggerHaptic } from "@/lib/device";

/**
 * Button
 * Reusable pill/rounded button with >=44px tap targets and pressed scale state.
 */
export function Button({
  children,
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  iconLeft = null,
  iconRight = null,
  haptic = "light",
  className = "",
  onClick,
  type = "button",
  ...props
}) {
  const variants = {
    primary:
      "bg-linear-to-r from-[#07163B] to-[#122D6E] text-white hover:brightness-110 shadow-[0_6px_18px_rgba(7,22,59,0.3)] dark:from-[#2563EB] dark:to-[#1D4ED8]",
    plum:
      "bg-linear-to-r from-[#07163B] to-[#122D6E] text-white hover:brightness-110 shadow-[0_6px_18px_rgba(7,22,59,0.3)] dark:from-[#2563EB] dark:to-[#1D4ED8]",
    orange:
      "bg-linear-to-r from-[#FF8A00] to-[#F56E00] text-white hover:brightness-95 shadow-[0_6px_18px_rgba(245,110,0,0.3)]",
    lime:
      "bg-linear-to-r from-[#FF8A00] to-[#F56E00] text-white hover:brightness-95 shadow-[0_6px_18px_rgba(245,110,0,0.3)]",
    success:
      "bg-[#22A06B] text-white hover:brightness-95 shadow-[0_4px_12px_rgba(34,160,107,0.26)]",
    outline:
      "border-[1.5px] border-[#C9D6EE] bg-surface text-ink hover:bg-[#EAF1FD] dark:border-border-strong dark:hover:bg-subtle",
    ghost:
      "bg-transparent text-ink-secondary hover:bg-subtle hover:text-ink",
    danger:
      "bg-state-error-bg text-state-error border border-state-error/25 hover:opacity-90",
  };

  const sizes = {
    sm: "min-h-11 px-4 text-[13px] rounded-full",
    md: "min-h-12 px-5 text-[15px] rounded-full",
    lg: "min-h-13.5 px-6 text-[16px] rounded-full",
  };

  const handleClick = (e) => {
    if (disabled || loading) return;
    if (haptic) triggerHaptic(haptic);
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition duration-150 active:scale-[0.98] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        iconLeft && <span className="inline-flex shrink-0">{iconLeft}</span>
      )}
      <span>{children}</span>
      {!loading && iconRight && <span className="inline-flex shrink-0">{iconRight}</span>}
    </button>
  );
}
