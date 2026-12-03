"use client";

import { AppHeader } from "@/components/AppHeader";

/**
 * TopBar
 * Wraps the unified AppHeader so secondary screens (Lobby, Quiz, Poll, Results, Forgot Password)
 * always display the consistent "Quizo" brand wordmark at the very top alongside
 * back/right actions and an optional clear screen title underneath.
 */
export function TopBar({
  title,
  subtitle,
  onBack,
  showBack = true,
  rightSlot = null,
  transparent = false,
}) {
  return (
    <div className="w-full">
      <AppHeader
        showBack={showBack}
        onBack={onBack}
        rightSlot={rightSlot}
        transparent={transparent}
      />

      {(title || subtitle) && (
        <div className="px-4 pb-2 pt-2.5 text-center">
          {title && (
            <h1 className="truncate text-[20px] font-bold tracking-[-0.015em] text-ink">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="mt-0.5 truncate text-[13px] font-medium text-ink-secondary">{subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}
