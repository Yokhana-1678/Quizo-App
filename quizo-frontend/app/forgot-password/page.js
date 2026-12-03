"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck } from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { AuthBackdrop } from "@/components/AuthBackdrop";
import { TopBar } from "@/components/TopBar";
import { Input } from "@/components/Input";
import { CodeInput } from "@/components/CodeInput";
import { Button } from "@/components/Button";
import { useToast } from "@/components/ToastProvider";
import { authApi } from "@/lib/api";
import { playSound, triggerHaptic } from "@/lib/device";

/**
 * Page 5 — C-05: Forgot Password Screen (3 Steps)
 * Step 1 matches Reference Image 5: back button, Quizo logo, 3D-feel Blue Padlock +
 * Orange Refresh Arrow illustration, Email input, Send Reset Code CTA, "or" divider,
 * and outlined "Back to Login" pill button.
 */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [resending, setResending] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState({ delivered: false, demoCode: null });
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address (e.g. name@example.com).");
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.requestPasswordReset(email);
      setDeliveryInfo({ delivered: res.delivered, demoCode: res.demoCode });
      setOtp("");
      triggerHaptic("success");
      toast({
        title: res.delivered ? "Reset Code Emailed!" : "4-Digit Reset Code Generated",
        description: res.delivered
          ? `Check ${res.sentTo} for your 4-digit Quizo reset code.`
          : `Test mode code for ${res.sentTo}: ${res.demoCode}`,
        variant: res.delivered ? "success" : "info",
        duration: 5000,
      });
      setResendTimer(30);
      setStep(2);
    } catch (err) {
      triggerHaptic("error");
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendTimer > 0 || resending) return;
    setError("");
    setResending(true);
    try {
      const res = await authApi.requestPasswordReset(email);
      setDeliveryInfo({ delivered: res.delivered, demoCode: res.demoCode });
      setOtp("");
      setResendTimer(30);
      triggerHaptic("success");
      toast({
        title: res.delivered ? "New Code Sent to Email" : "New Reset Code Generated",
        description: res.delivered
          ? `A fresh 4-digit code was sent to ${res.sentTo}.`
          : `New test code for ${res.sentTo}: ${res.demoCode}`,
        variant: res.delivered ? "success" : "info",
        duration: 5000,
      });
    } catch (err) {
      triggerHaptic("error");
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    if (otp.length < 4) {
      setError("Enter all 4 digits of the verification code.");
      return;
    }
    setLoading(true);
    try {
      await authApi.verifyResetOtp(otp, email);
      triggerHaptic("success");
      setStep(3);
    } catch (err) {
      triggerHaptic("error");
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await authApi.resetPassword(newPassword, email);
      playSound("complete");
      triggerHaptic("success");
      toast({
        title: "Password Updated",
        description: "You can now login with your new password.",
        variant: "success",
      });
      router.replace("/auth?tab=login");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <MobileShell className="bg-auth">
      <div className="relative min-h-dvh overflow-hidden">
        <AuthBackdrop />

        <div className="relative z-10">
          <TopBar
            transparent
            onBack={() => (step > 1 ? setStep(step - 1) : router.push("/auth?tab=login"))}
            rightSlot={
              step > 1 ? (
                <span className="num-tabular rounded-full bg-surface/85 px-2.5 py-1 text-[12px] font-bold text-ink-secondary shadow-xs">
                  {step} / 3
                </span>
              ) : null
            }
          />

          <div className="mx-auto w-full max-w-95 px-5 pb-10 safe-bottom">
            {step === 1 && (
              <div className="animate-fade-up mt-3 flex flex-col items-center text-center">
                <PadlockResetIllustration />

                <h1 className="mt-3 text-[26px] font-extrabold tracking-[-0.02em] text-brand-ink">
                  Forgot Password?
                </h1>
                <p className="mt-1.5 max-w-72 text-[14px] leading-relaxed text-ink-secondary">
                  No worries! Enter your email address and we&apos;ll email you a 4-digit reset code.
                </p>

                <form onSubmit={handleRequestCode} className="mt-6 w-full space-y-4 text-left">
                  <Input
                    id="reset-email"
                    label="Email Address"
                    icon={Mail}
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError("");
                    }}
                    error={error}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={loading}
                    iconRight={<ArrowRight className="h-5 w-5" />}
                  >
                    Send Reset Code
                  </Button>
                </form>

                {/* 'or' divider + Outlined Back to Login Pill matching Image 5 */}
                <div className="my-5 flex w-full items-center gap-3">
                  <span className="h-px flex-1 bg-border-subtle" />
                  <span className="text-[12px] font-medium text-ink-secondary">or</span>
                  <span className="h-px flex-1 bg-border-subtle" />
                </div>

                <Button
                  variant="outline"
                  size="lg"
                  fullWidth
                  onClick={() => router.push("/auth?tab=login")}
                >
                  Back to Login
                </Button>
              </div>
            )}

            {step === 2 && (
              <div className="animate-fade-up mt-6 rounded-3xl border border-border-subtle bg-surface p-5 shadow-card">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-badge-navy-bg text-badge-navy-ink">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-[21px] font-extrabold tracking-[-0.02em] text-brand-ink">
                  Verify Reset Code
                </h2>
                <p className="mt-1 text-[14px] text-ink-secondary">
                  Enter the 4-digit code sent to <strong className="text-ink">{email}</strong>.
                  <span className="block text-[12px] text-ink-muted">
                    Code expires in 5 minutes.
                  </span>
                </p>

                {deliveryInfo.delivered ? (
                  <div className="mt-3 rounded-2xl border border-[#86EFAC] bg-[#E8F7F0] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#15803D] dark:border-[#4ADE80]/40 dark:bg-[#15803D]/25 dark:text-[#86EFAC]">
                    Email sent! Check your inbox (and spam folder) for your 4-digit Quizo code.
                  </div>
                ) : (
                  deliveryInfo.demoCode && (
                    <div className="mt-3 rounded-2xl border border-[#C9D6EE] bg-[#EAF1FD] px-3.5 py-2.5 text-[12.5px] text-ink-secondary dark:border-[#3B82F6]/35 dark:bg-[#1E3A8A]/25">
                      <p className="font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                        Local Test Code: <span className="num-tabular tracking-widest">{deliveryInfo.demoCode}</span>
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-ink-secondary">
                        Add EmailJS keys in <code>quizo-backend/.env</code> to send this code to real email inboxes.
                      </p>
                    </div>
                  )
                )}

                <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                  <CodeInput
                    length={4}
                    value={otp}
                    onChange={(val) => {
                      setOtp(val);
                      setError("");
                    }}
                    variant="surface"
                    error={error}
                  />

                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-ink-secondary">Didn&apos;t get the code?</span>
                    <button
                      type="button"
                      disabled={resendTimer > 0 || resending}
                      onClick={handleResendCode}
                      className={`num-tabular font-bold ${
                        resendTimer > 0 || resending ? "text-ink-muted" : "text-brand-link-blue"
                      }`}
                    >
                      {resending
                        ? "Sending..."
                        : resendTimer > 0
                          ? `Resend in ${resendTimer}s`
                          : "Resend Code"}
                    </button>
                  </div>

                  <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
                    Verify & Continue
                  </Button>
                </form>
              </div>
            )}

            {step === 3 && (
              <div className="animate-fade-up mt-6 rounded-3xl border border-border-subtle bg-surface p-5 shadow-card">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-state-success-bg text-state-success">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-[21px] font-extrabold tracking-[-0.02em] text-brand-ink">
                  Create New Password
                </h2>
                <p className="mt-1 text-[14px] text-ink-secondary">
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
                      setError("");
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
                      setError("");
                    }}
                    error={error}
                  />
                  <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
                    Save New Password
                  </Button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </MobileShell>
  );
}

/** Reference Image 5 Custom Vector Illustration: Blue Padlock + Orange Refresh Arrow */
function PadlockResetIllustration() {
  return (
    <svg viewBox="0 0 210 154" className="h-36 w-auto" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="fp-padlock" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#609AF8" />
          <stop offset="100%" stopColor="#265FD1" />
        </linearGradient>
        <linearGradient id="fp-orange" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFA000" />
          <stop offset="100%" stopColor="#F56E00" />
        </linearGradient>
      </defs>

      {/* Soft backdrop glow */}
      <ellipse cx="102" cy="84" rx="74" ry="50" fill="var(--token-blob-b)" opacity="0.65" />

      {/* Orange burst sparks top-right */}
      <g stroke="url(#fp-orange)" strokeWidth="4.5" strokeLinecap="round">
        <line x1="142" y1="32" x2="147" y2="18" />
        <line x1="152" y1="42" x2="165" y2="32" />
        <line x1="156" y1="53" x2="170" y2="51" />
      </g>

      {/* Padlock Shackle */}
      <path
        d="M 74 62 V 44 C 74 28 86 18 100 18 C 114 18 126 28 126 44 V 62"
        stroke="#2B65D9"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M 74 62 V 44 C 74 28 86 18 100 18 C 114 18 126 28 126 44 V 62"
        stroke="#73A9FA"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Padlock Body */}
      <rect x="58" y="56" width="84" height="76" rx="20" fill="url(#fp-padlock)" />

      {/* Keyhole */}
      <circle cx="96" cy="86" r="8" fill="#102552" />
      <path d="M 91 88 L 89 108 H 103 L 101 88 Z" fill="#102552" />

      {/* Overlapping White Circle + Orange Refresh Arrow */}
      <circle cx="136" cy="100" r="32" fill="#FFFFFF" stroke="#E4EEFF" strokeWidth="3" />
      <path
        d="M 152 104 A 18 18 0 1 1 148 86"
        stroke="url(#fp-orange)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path d="M 141 87 L 154 89 L 151 76 Z" fill="#F56E00" />
    </svg>
  );
}
