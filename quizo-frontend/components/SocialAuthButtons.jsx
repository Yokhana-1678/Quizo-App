"use client";

/**
 * SocialAuthButtons
 * Crisp cross-platform SVG Google and Apple brand icons (renders cleanly on Windows,
 * Android, iOS, and Web without relying on platform-specific font glyphs).
 */
export function SocialAuthButtons({ onSelect, dividerText = "Or continue with" }) {
  return (
    <div className="mt-6">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-border-subtle" />
        <span className="text-[12px] font-medium text-ink-secondary">{dividerText}</span>
        <span className="h-px flex-1 bg-border-subtle" />
      </div>

      <div className="mt-4 flex justify-center gap-4">
        <button
          type="button"
          onClick={() => onSelect?.("Google")}
          aria-label="Continue with Google"
          className="flex h-12 w-14 items-center justify-center rounded-2xl border border-border-subtle bg-surface shadow-card transition active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.9 9.2-7.4 0-.5-.1-.9-.1-1.3H12z"
            />
            <path
              fill="#34A853"
              d="M3.5 7.3l3.2 2.4C7.6 7.8 9.6 6.4 12 6.4c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.3z"
            />
            <path
              fill="#FBBC05"
              d="M12 21.6c2.5 0 4.7-.8 6.3-2.3l-3-2.4c-.8.6-1.9 1-3.3 1-2.5 0-4.7-1.7-5.5-4l-3.3 2.5C4.9 19.5 8.2 21.6 12 21.6z"
            />
            <path
              fill="#4285F4"
              d="M21.1 12.9H12v-2.7h9.2c.1.5.1 1 .1 1.7 0 2.5-.9 5.5-3 7.4l-3-2.4c.9-.6 1.6-1.5 1.9-2.8H12v-1.2h9.1z"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => onSelect?.("Apple")}
          aria-label="Continue with Apple"
          className="flex h-12 w-14 items-center justify-center rounded-2xl border border-border-subtle bg-surface text-ink shadow-card transition active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M16.365 1.43c0 1.14-.465 2.22-1.22 3.01-.78.81-2.06 1.44-3.15 1.35-.14-1.1.4-2.26 1.15-3.03.8-.83 2.13-1.43 3.22-1.33zM20.5 17.16c-.36.83-.79 1.59-1.28 2.29-.67.95-1.22 1.61-1.64 1.98-.66.6-1.36.91-2.12.93-.54 0-1.19-.15-1.96-.46-.77-.31-1.48-.46-2.13-.46-.68 0-1.41.15-2.18.46-.78.31-1.4.47-1.88.49-.72.03-1.44-.29-2.16-.96-.46-.4-1.03-1.09-1.72-2.07-.74-1.05-1.35-2.27-1.83-3.66-.51-1.5-.77-2.95-.77-4.35 0-1.61.39-2.95 1.18-4.01.78-1.06 1.79-1.61 3.03-1.64.6 0 1.39.18 2.38.55.98.37 1.62.55 1.9.55.21 0 .9-.22 2.08-.65 1.11-.4 2.05-.56 2.82-.5 2.09.17 3.66.99 4.71 2.47-1.87 1.13-2.79 2.71-2.77 4.74.02 1.58.59 2.9 1.72 3.94.51.49 1.11.87 1.79 1.14-.14.42-.3.84-.47 1.24z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
