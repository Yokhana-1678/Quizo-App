"use client";

/**
 * Card
 * Consistent rounded container with optional pastel tints matching Reference Image 4.
 */
export function Card({
  children,
  tint = "default",
  padding = "md",
  onClick,
  className = "",
  ...props
}) {
  const tints = {
    default: "bg-surface border border-border-subtle",
    lime: "bg-[#FFF3E6] text-ink border border-[#FED7AA] dark:bg-[#2A2118] dark:border-[#FF7A00]/30",
    plum: "bg-linear-to-br from-[#07163B] to-[#122D6E] text-white border border-white/10 shadow-[0_8px_24px_rgba(7,22,59,0.28)]",
    navy: "bg-linear-to-br from-[#07163B] to-[#122D6E] text-white border border-white/10 shadow-[0_8px_24px_rgba(7,22,59,0.28)]",
    blue: "bg-tint-blue border border-transparent dark:border-[#38BDF8]/25",
    mint: "bg-tint-mint border border-transparent dark:border-[#22C55E]/25",
    lavender: "bg-tint-lavender border border-transparent dark:border-[#A78BFA]/25",
    amber: "bg-tint-amber border border-transparent dark:border-[#FBBF24]/25",
  };

  const paddings = {
    none: "p-0",
    sm: "p-3",
    md: "p-4",
    lg: "p-5",
  };

  const Component = onClick ? "button" : "div";
  const hasCustomShadow = tint === "plum" || tint === "navy";

  return (
    <Component
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full rounded-2xl text-left transition duration-150 ${
        hasCustomShadow ? "" : "shadow-card"
      } ${tints[tint] || tints.default} ${paddings[padding] || paddings.md} ${
        onClick ? "cursor-pointer active:scale-[0.985]" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
