"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AuthScreen } from "./AuthScreen";

function AuthRouteReader() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("tab") === "register" ? "register" : "login";
  return <AuthScreen key={initialMode} initialMode={initialMode} />;
}

/**
 * Auth Route (/auth?tab=login | /auth?tab=register)
 */
export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <MobileShell className="bg-white">
          <div className="flex min-h-dvh items-center justify-center bg-white">
            <Loader2 className="h-7 w-7 animate-spin text-[#0E3278]" />
          </div>
        </MobileShell>
      }
    >
      <AuthRouteReader />
    </Suspense>
  );
}
