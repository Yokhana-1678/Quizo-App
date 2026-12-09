"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AuthBackdrop } from "@/components/AuthBackdrop";
import { QuizoLogo } from "@/components/QuizoLogo";
import { Button } from "@/components/Button";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";

/**
 * Page 1 — C-01: Splash Screen
 * Slightly deeper ice-blue backdrop, crisp Quizo vector wordmark + '?' cards,
 * wider horizontal loading line, and a "Get Started" CTA once loading finishes
 * leading directly into Page 2 (Onboarding).
 */
export default function SplashPage() {
  const router = useRouter();
  const { authReady, isAuthenticated } = useFirebaseAuth();
  const [progress, setProgress] = useState(12);
  const [ready, setReady] = useState(false);

  // Maintain authentication sessions when users reopen Quizo
  useEffect(() => {
    if (authReady && isAuthenticated) {
      router.replace("/home");
    }
  }, [authReady, isAuthenticated, router]);

  useEffect(() => {
    const tick = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(tick);
          return 100;
        }
        return Math.min(100, prev + 8);
      });
    }, 150);

    const doneTimer = setTimeout(() => {
      setProgress(100);
      setReady(true);
    }, 1850);

    return () => {
      clearInterval(tick);
      clearTimeout(doneTimer);
    };
  }, []);

  return (
    <MobileShell className="bg-auth">
      <div className="relative flex min-h-dvh flex-col items-center justify-between overflow-hidden pt-[max(3.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <AuthBackdrop />

        <div aria-hidden="true" className="h-4 w-full shrink-0" />

        {/* Centerpiece: Single Hero Quizo Wordmark + '?' Cards + Tagline */}
        <div className="animate-fade-up relative z-10 flex flex-col items-center text-center">
          <QuizoLogo size="lg" showSparks={false} showEmblem />
          <p className="mt-6 text-[20px] font-semibold tracking-[-0.01em] text-brand-ink">
            Learn. Play. Excel.
          </p>
        </div>

        {/* Bottom Area: Loading Spinner + Wider Progress Bar -> Get Started Button */}
        <div className="relative z-10 flex w-full max-w-72 flex-col items-center gap-5 pb-6">
          {!ready ? (
            <div className="flex w-full flex-col items-center gap-5">
              <svg
                width="42"
                height="42"
                viewBox="0 0 38 38"
                role="status"
                aria-label="Loading Quizo"
                className="animate-spin"
              >
                <circle
                  cx="19"
                  cy="19"
                  r="15"
                  fill="none"
                  stroke="var(--token-blob-b)"
                  strokeWidth="3.6"
                />
                <path
                  d="M 19 4 A 15 15 0 1 1 6.5 27.5"
                  fill="none"
                  stroke="var(--token-action-primary)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>

              {/* Wider, clearly visible loading line */}
              <div
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full max-w-60 overflow-hidden rounded-full bg-blob-b shadow-inner"
              >
                <div
                  className="h-full rounded-full bg-action-primary transition-all duration-200 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="animate-fade-up w-full space-y-2.5">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                iconRight={<ArrowRight className="h-5 w-5" />}
                onClick={() => router.push("/onboarding")}
              >
                Get Started
              </Button>
            </div>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
