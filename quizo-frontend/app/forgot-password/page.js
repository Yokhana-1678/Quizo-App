"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { QuizoBrandIcon } from "@/components/QuizoBrandIcon";
import { Input } from "@/components/Input";
import { CodeInput } from "@/components/CodeInput";
import { useToast } from "@/components/ToastProvider";
import { authApi } from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Forgot Password Screen (3 Steps: Request Email OTP -> Verify 4-Digit Code -> New Password)
 * Step 1 reproduces the exact uploaded Forgot Password reference:
 * warm cream backdrop (#FAF8F2), soft light-blue organic waves & dots, circular white back button,
 * Quizo app icon + wordmark, blue padlock with orange circular reset arrow, centered heading & copy,
 * white Email Address input with mail icon, deep navy pill "Send Reset Code ->" button,
 * subtle "or" divider, and outlined white "Back to Login" pill button.
 */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [resending, setResending] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleBack = () => {
    triggerHaptic("light");
    setError("");
    if (step > 1) {
      setStep((prev) => prev - 1);
    } else {
      router.push("/auth?tab=login");
    }
  };

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError("");
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError("Please enter your registered email address.");
      triggerHaptic("error");
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address (e.g. you@example.com).");
      triggerHaptic("error");
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.requestPasswordReset(trimmedEmail);
      setOtp("");
      setResetToken("");
      setResendTimer(30);
      playSound("correct");
      triggerHaptic("success");
      toast({
        title: "Reset Code Sent!",
        description: `We emailed a 4-digit verification code to ${res.sentTo || trimmedEmail}.`,
        variant: "success",
        duration: 4500,
      });
      setStep(2);
    } catch (err) {
      const message =
        err?.message || "Unable to send the reset code right now. Please try again.";
      setError(message);
      triggerHaptic("error");
      toast({
        title: "Could Not Send Reset Code",
        description: message,
        variant: "error",
        duration: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendTimer > 0 || resending) return;
    setError("");
    setResending(true);
    try {
      const res = await authApi.requestPasswordReset(email.trim());
      setOtp("");
      setResendTimer(30);
      triggerHaptic("success");
      toast({
        title: "New Code Sent",
        description: `A fresh 4-digit code was emailed to ${res.sentTo || email.trim()}.`,
        variant: "success",
        duration: 4500,
      });
    } catch (err) {
      const message = err?.message || "Could not resend the verification code.";
      setError(message);
      triggerHaptic("error");
      toast({
        title: "Resend Failed",
        description: message,
        variant: "error",
      });
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    if (otp.length < 4) {
      setError("Enter all 4 digits of the verification code.");
      triggerHaptic("error");
      return;
    }
    setLoading(true);
    try {
      const verified = await authApi.verifyResetOtp(otp, email.trim());
      setResetToken(verified?.resetToken || "");
      playSound("correct");
      triggerHaptic("success");
      toast({
        title: "Code Verified",
        description: "Create a new password for your Quizo account.",
        variant: "success",
      });
      setStep(3);
    } catch (err) {
      const message = err?.message || "Invalid or expired 4-digit code.";
      setError(message);
      triggerHaptic("error");
      toast({
        title: "Verification Failed",
        description: message,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      triggerHaptic("error");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      triggerHaptic("error");
      return;
    }
    setLoading(true);
    try {
      await authApi.resetPassword(newPassword, email.trim(), resetToken);
      playSound("complete");
      triggerHaptic("success");
      toast({
        title: "Password Updated",
        description: "You can now log in with your new password.",
        variant: "success",
      });
      router.replace("/auth?tab=login");
    } catch (err) {
      const message = err?.message || "Could not update your password.";
      setError(message);
      triggerHaptic("error");
      toast({
        title: "Password Reset Failed",
        description: message,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <MobileShell className="bg-[#FAF8F2]">
      <div
        style={{
          "--token-ink": "#0B1B3F",
          "--token-ink-secondary": "#5C687C",
          "--token-ink-muted": "#7A869A",
          "--token-surface": "#FFFFFF",
          "--token-border-subtle": "#D2DEEE",
          "--token-input-bg": "#FFFFFF",
          "--token-input-border": "#D2DEEE",
          "--token-input-focus-bg": "#FFFFFF",
          "--token-input-focus-border": "#0B2154",
          "--token-input-focus-ring": "rgba(11, 33, 84, 0.12)",
        }}
        className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FAF8F2] text-[#0B1B3F] safe-top safe-bottom"
      >
        <ForgotPasswordBackdrop />

        {/* Top Bar: Circular White Back Button + Quizo Brand Icon & Wordmark */}
        <header className="relative z-10 flex items-center justify-between px-5 pt-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={handleBack}
              aria-label={step > 1 ? "Go back to previous step" : "Back to Login"}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white text-[#0B1B3F] shadow-[0_4px_14px_rgba(11,27,63,0.08)] transition hover:scale-[1.03] active:scale-95"
            >
              <ArrowLeft className="h-5 w-5 stroke-[2.2]" />
            </button>

            <div className="inline-flex items-center gap-2 select-none">
              <QuizoBrandIcon
                size={30}
                className="rounded-[9px] shadow-[0_4px_10px_rgba(11,27,63,0.16)]"
              />
              <CompactQuizoWordmark />
            </div>
          </div>

          {step > 1 && (
            <span className="num-tabular rounded-full bg-white/90 px-3 py-1 text-[12px] font-bold text-[#4B5A72] shadow-[0_2px_8px_rgba(11,27,63,0.06)]">
              {step} / 3
            </span>
          )}
        </header>

        {/* Main Centered Content */}
        <div className="relative z-10 mx-auto flex w-full max-w-97.5 flex-1 flex-col px-6 pb-10 pt-5">
          {step === 1 && (
            <div className="animate-fade-up flex flex-1 flex-col items-center text-center">
              {/* Padlock + Orange Reset Arrow Illustration */}
              <div className="mt-2">
                <PadlockResetIllustration />
              </div>

              {/* Heading & Description */}
              <h1 className="mt-5 text-[28px] font-extrabold leading-[1.18] tracking-tight text-[#0B1B3F]">
                Forgot Password?
              </h1>
              <p className="mt-2.5 max-w-75 text-[14.5px] font-medium leading-[1.55] text-[#5C687C]">
                No worries! Enter your email address and we&apos;ll email you a 4-digit reset code.
              </p>

              {/* Email Form */}
              <form
                onSubmit={handleRequestCode}
                noValidate
                className="mt-7 w-full text-left"
              >
                <label
                  htmlFor="reset-email"
                  className="mb-2 block text-[13.5px] font-semibold text-[#0E1E44]"
                >
                  Email Address
                </label>

                <div
                  className={`flex h-13.5 w-full items-center gap-3 rounded-[15px] border bg-white px-4 shadow-[0_2px_8px_rgba(11,27,63,0.03)] transition-all ${
                    error
                      ? "border-[#E5484D] ring-3 ring-[#E5484D]/12"
                      : "border-[#D2DEEE] focus-within:border-[#0B2154] focus-within:ring-3 focus-within:ring-[#0B2154]/10"
                  }`}
                >
                  <Mail
                    className="h-4.75 w-4.75 shrink-0 text-[#4F5D73] stroke-[1.85]"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    disabled={loading}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                    aria-invalid={Boolean(error)}
                    className="w-full min-w-0 bg-transparent text-[15px] font-medium text-[#0B1B3F] placeholder:text-[#667387] focus:outline-none disabled:opacity-60 [&:-webkit-autofill]:shadow-[0_0_0_1000px_#ffffff_inset] [&:-webkit-autofill]:[-webkit-text-fill-color:#0B1B3F]"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="mt-2 flex items-start gap-1.5 px-1 text-[12.5px] font-medium text-[#E5484D]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                {/* Primary Deep Navy Pill CTA */}
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-5 flex h-13.5 w-full items-center justify-center gap-2.5 rounded-full bg-linear-to-r from-[#091F4E] via-[#0B245A] to-[#0E2D6E] px-6 text-[16px] font-bold tracking-[-0.01em] text-white shadow-[0_10px_24px_rgba(10,33,84,0.28)] transition hover:brightness-110 active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      <span>Sending Reset Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Reset Code</span>
                      <ArrowRight className="h-4.75 w-4.75 stroke-[2.2]" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              {/* Horizontal 'or' Divider */}
              <div className="my-6 flex w-full items-center gap-4">
                <span className="h-px flex-1 bg-[#E3E7EE]" />
                <span className="text-[13px] font-medium text-[#6B7688]">or</span>
                <span className="h-px flex-1 bg-[#E3E7EE]" />
              </div>

              {/* Outlined White Back to Login Pill Button */}
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  triggerHaptic("light");
                  router.push("/auth?tab=login");
                }}
                className="flex h-13.5 w-full items-center justify-center rounded-full border border-[#C8D7EA] bg-white px-6 text-[16px] font-bold tracking-[-0.01em] text-[#0B1B3F] shadow-[0_2px_8px_rgba(11,27,63,0.04)] transition hover:border-[#A9C2E3] hover:bg-[#F8FAFE] active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                Back to Login
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="animate-fade-up mt-6 rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-[0_12px_32px_rgba(11,27,63,0.08)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2FE] text-[#0B2154]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1B3F]">
                Verify Reset Code
              </h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#5C687C]">
                Enter the 4-digit code emailed to{" "}
                <strong className="font-semibold text-[#0B1B3F]">{email.trim()}</strong>.
                <span className="mt-0.5 block text-[12px] text-[#7A869A]">
                  Code expires in 5 minutes. Check your spam folder if you don&apos;t see it.
                </span>
              </p>

              <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                <CodeInput
                  length={4}
                  value={otp}
                  onChange={(val) => {
                    setOtp(val);
                    if (error) setError("");
                  }}
                  variant="surface"
                  error={error}
                />

                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#5C687C]">Didn&apos;t receive the email?</span>
                  <button
                    type="button"
                    disabled={resendTimer > 0 || resending}
                    onClick={handleResendCode}
                    className={`num-tabular font-bold transition ${
                      resendTimer > 0 || resending
                        ? "cursor-not-allowed text-[#9AA5B8]"
                        : "cursor-pointer text-[#1E54B7] hover:underline"
                    }`}
                  >
                    {resending
                      ? "Sending..."
                      : resendTimer > 0
                        ? `Resend in ${resendTimer}s`
                        : "Resend Code"}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#091F4E] via-[#0B245A] to-[#0E2D6E] px-6 text-[15.5px] font-bold text-white shadow-[0_8px_20px_rgba(10,33,84,0.25)] transition hover:brightness-110 active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                  <span>{loading ? "Verifying..." : "Verify & Continue"}</span>
                </button>
              </form>
            </div>
          )}

          {step === 3 && (
            <div className="animate-fade-up mt-6 rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-[0_12px_32px_rgba(11,27,63,0.08)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F7F0] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1B3F]">
                Create New Password
              </h2>
              <p className="mt-1.5 text-[14px] text-[#5C687C]">
                Choose a strong password with at least 6 characters.
              </p>

              <form onSubmit={handleResetPassword} className="mt-5 space-y-3.5">
                <Input
                  id="new-password"
                  icon={Lock}
                  type="password"
                  label="New Password"
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError("");
                  }}
                />
                <Input
                  id="confirm-new-password"
                  icon={Lock}
                  type="password"
                  label="Confirm New Password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError("");
                  }}
                  error={error}
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 flex h-13 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#091F4E] via-[#0B245A] to-[#0E2D6E] px-6 text-[15.5px] font-bold text-white shadow-[0_8px_20px_rgba(10,33,84,0.25)] transition hover:brightness-110 active:scale-[0.985] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                  <span>{loading ? "Saving..." : "Save New Password"}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </MobileShell>
  );
}

/** Cream & Soft Light-Blue Organic Decorative Backdrop matching the uploaded reference */
function ForgotPasswordBackdrop() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Top-left soft sweeping light-blue diagonal wave */}
      <path d="M 0 0 H 192 C 146 86 78 154 0 214 Z" fill="#DDEAFB" />
      <path d="M 0 0 H 84 C 58 32 28 56 0 70 Z" fill="#C4DCFA" opacity="0.88" />

      {/* Mid-left floating pale-blue circle */}
      <circle cx="54" cy="202" r="16" fill="#CBE0FA" />

      {/* Top-right sweeping light-blue crescent + nested deeper crescent */}
      <path
        d="M 390 0 H 302 C 244 68 238 184 286 284 C 314 342 352 392 390 424 Z"
        fill="#DDEAFB"
      />
      <path
        d="M 390 144 C 316 196 296 312 340 412 C 354 446 372 470 390 486 Z"
        fill="#C9DFFA"
        opacity="0.82"
      />

      {/* Top-right floating circle */}
      <circle cx="326" cy="122" r="20" fill="#BAD4F8" />

      {/* Bottom-left soft light-blue lobe behind Back to Login */}
      <path
        d="M 0 640 C 66 664 88 734 48 802 C 34 824 18 836 0 844 Z"
        fill="#DDEAFB"
      />

      {/* Subtle bottom-right edge accent */}
      <path d="M 346 844 C 362 834 378 828 390 826 V 844 Z" fill="#DDEAFB" />
    </svg>
  );
}

/** Compact Quizo Wordmark paired with QuizoBrandIcon in the top header */
function CompactQuizoWordmark() {
  return (
    <svg
      width="82"
      viewBox="0 0 256 78"
      fill="none"
      role="img"
      aria-label="Quizo"
      className="h-auto text-[#0B1B3F]"
    >
      {/* Q */}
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
        stroke="#FF7A00"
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
      {/* i + signature golden-orange dot */}
      <line
        x1="141"
        y1="29"
        x2="141"
        y2="60.5"
        stroke="currentColor"
        strokeWidth="11.5"
        strokeLinecap="round"
      />
      <circle cx="141" cy="12.5" r="6.4" fill="#FFA000" />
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
  );
}

/** Custom Padlock + Orange Circular Reset Arrow Illustration matching the reference */
function PadlockResetIllustration() {
  return (
    <svg viewBox="0 0 212 156" className="h-37 w-auto" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="fp-body-grad" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#5892F2" />
          <stop offset="55%" stopColor="#457DE6" />
          <stop offset="100%" stopColor="#3267D6" />
        </linearGradient>
        <linearGradient id="fp-arrow-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF9800" />
          <stop offset="100%" stopColor="#F56E00" />
        </linearGradient>
      </defs>

      {/* Soft pale-blue oval backdrop behind padlock */}
      <ellipse
        cx="104"
        cy="88"
        rx="68"
        ry="46"
        transform="rotate(-8 104 88)"
        fill="#D5E5FA"
      />

      {/* Three vibrant orange spark rays top-right */}
      <g stroke="url(#fp-arrow-grad)" strokeWidth="4.6" strokeLinecap="round">
        <line x1="143" y1="34" x2="148" y2="18" />
        <line x1="153" y1="44" x2="167" y2="33" />
        <line x1="157" y1="56" x2="172" y2="54" />
      </g>

      {/* Padlock U-Shackle */}
      <path
        d="M 75 63 V 44 C 75 27.5 87 17 101 17 C 115 17 127 27.5 127 44 V 63"
        stroke="#2E64D6"
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path
        d="M 75 63 V 44 C 75 27.5 87 17 101 17 C 115 17 127 27.5 127 44 V 63"
        stroke="#82B0FA"
        strokeWidth="6.2"
        strokeLinecap="round"
      />

      {/* Padlock Body */}
      <rect x="57" y="57" width="86" height="78" rx="22" fill="url(#fp-body-grad)" />
      {/* Subtle top-left soft sheen */}
      <rect
        x="61"
        y="61"
        width="78"
        height="70"
        rx="19"
        stroke="#7CB0FA"
        strokeOpacity="0.28"
        strokeWidth="2"
      />

      {/* Dark Navy Keyhole */}
      <circle cx="96" cy="87" r="7.8" fill="#0B1B40" />
      <path d="M 91.5 90 L 89.2 109.5 H 102.8 L 100.5 90 Z" fill="#0B1B40" />

      {/* Overlapping White Circle Badge with Soft Blue Halo */}
      <circle cx="136" cy="103" r="32" fill="#FFFFFF" stroke="#D9E8FC" strokeWidth="4" />

      {/* Vibrant Orange Clockwise Circular Reset Arrow */}
      <path
        d="M 151.5 107.5 A 17.5 17.5 0 1 1 148 89.5"
        stroke="url(#fp-arrow-grad)"
        strokeWidth="7.2"
        strokeLinecap="round"
      />
      <path d="M 140 90.5 L 154.5 92.5 L 151.5 78.5 Z" fill="#F56E00" />
    </svg>
  );
}
