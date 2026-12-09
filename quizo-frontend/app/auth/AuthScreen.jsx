"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { MobileShell } from "@/components/MobileShell";
import { QuizoLogo } from "@/components/QuizoLogo";
import { useToast } from "@/components/ToastProvider";
import { useFirebaseAuth } from "@/components/FirebaseAuthProvider";
import { authApi } from "@/lib/api";
import {
  extractFirebaseUserProfile,
  formatFirebaseAuthError,
  signInWithAppleFirebase,
  signInWithGoogleFirebase,
  upsertFirestoreUserProfile,
} from "@/lib/firebaseAuth";
import { playSound, triggerHaptic } from "@/lib/device";
import "./auth.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Crisp White Auth Backdrop matching the reference Login & Sign Up screens:
 * Pure white (#FFFFFF) canvas with soft pale-blue corner waves and subtle floating orbs.
 */
function CrispAuthWaves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Top-left soft sweeping wave */}
      <path d="M 0 0 H 204 C 166 96 90 156 0 218 Z" fill="#EDF4FE" />
      <path d="M 0 0 H 112 C 84 48 44 82 0 108 Z" fill="#E2EEFD" opacity="0.85" />

      {/* Top-right soft circular orb & side wave */}
      <circle cx="322" cy="72" r="24" fill="#EDF4FE" />
      <path
        d="M 390 116 C 322 152 302 232 328 304 C 344 344 366 368 390 384 Z"
        fill="#EBF3FE"
      />
      <path
        d="M 390 166 C 342 198 326 258 346 312 C 358 340 374 358 390 370 Z"
        fill="#E1EDFD"
        opacity="0.72"
      />

      {/* Subtle mid-left orb */}
      <circle cx="50" cy="248" r="20" fill="#EFF5FE" />

      {/* Bottom-left soft orb */}
      <circle cx="48" cy="754" r="18" fill="#EBF3FE" />

      {/* Bottom-right layered pale waves */}
      <path d="M 164 844 C 212 752 296 710 390 694 V 844 Z" fill="#EDF4FE" />
      <path d="M 244 844 C 282 786 332 760 390 748 V 844 Z" fill="#E1EDFD" opacity="0.85" />
    </svg>
  );
}

/**
 * Clean White Input Field matching the reference Login & Sign Up screens:
 * - Pure white (#FFFFFF) fill with crisp border (#D5DFEC)
 * - Dark navy outline icon on left + thin vertical divider + readable input
 * - Optional eye visibility toggle for password fields & green check when valid
 */
function AuthField({
  id,
  label,
  icon: Icon,
  type = "text",
  placeholder,
  value,
  onChange,
  error = "",
  isValid = false,
  autoComplete,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword ? (showPassword ? "text" : "password") : type;
  const isFilled = Boolean(value && value.length > 0);

  const stateClass = error
    ? "is-error"
    : isValid
      ? "is-success"
      : isFilled
        ? "is-filled"
        : "";

  const handleFocus = (e) => {
    try {
      e.target.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      // Ignore in unsupported browsers
    }
  };

  return (
    <div className={`auth-field-group w-full ${error ? "has-error" : ""}`}>
      {label && (
        <label htmlFor={id} className="auth-field-label mb-1.5 block text-left">
          {label}
        </label>
      )}

      <div className={`auth-field flex items-center pl-4 pr-2 ${stateClass}`}>
        <Icon className="auth-field-icon h-5 w-5 shrink-0 stroke-[1.9]" />
        <span aria-hidden="true" className="auth-field-divider mx-3.5 h-6 w-px shrink-0" />

        <input
          id={id}
          type={resolvedType}
          value={value}
          onChange={onChange}
          onFocus={handleFocus}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          className="auth-input w-full min-w-0 bg-transparent py-3.5 focus:outline-none"
        />

        {!error && isValid && (
          <CheckCircle2
            aria-label="Valid field"
            className="mr-1.5 h-4.5 w-4.5 shrink-0 text-[#22A06B]"
          />
        )}

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#7C8799] transition hover:bg-[#F1F5FC] hover:text-[#0E3278]"
          >
            {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        )}
      </div>

      {error && (
        <p className="mt-1.5 flex items-center gap-1.5 px-1 text-[12px] font-medium text-[#E5484D]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/** Rounded-square Google & Apple social auth row matching the reference screens */
function SocialAuthRow({ dividerText, onSelect, loadingProvider, disabled, errorMessage }) {
  const isGoogleLoading = loadingProvider === "Google";
  const isAppleLoading = loadingProvider === "Apple";

  return (
    <div className="mt-6 w-full">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-[#E4EAF3]" />
        <span className="text-[13px] font-medium text-[#647084]">{dividerText}</span>
        <span className="h-px flex-1 bg-[#E4EAF3]" />
      </div>

      <div className="mt-4 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => onSelect("Google")}
          disabled={disabled}
          aria-label="Continue with Google"
          aria-busy={isGoogleLoading}
          className="auth-social-btn flex items-center justify-center enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGoogleLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#0B2252]" aria-hidden="true" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-5.5 w-5.5" aria-hidden="true">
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
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelect("Apple")}
          disabled={disabled}
          aria-label="Continue with Apple"
          aria-busy={isAppleLoading}
          className="auth-social-btn flex items-center justify-center text-[#0B2252] enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAppleLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#0B2252]" aria-hidden="true" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-5.5 w-5.5 fill-current" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.465 2.22-1.22 3.01-.78.81-2.06 1.44-3.15 1.35-.14-1.1.4-2.26 1.15-3.03.8-.83 2.13-1.43 3.22-1.33zM20.5 17.16c-.36.83-.79 1.59-1.28 2.29-.67.95-1.22 1.61-1.64 1.98-.66.6-1.36.91-2.12.93-.54 0-1.19-.15-1.96-.46-.77-.31-1.48-.46-2.13-.46-.68 0-1.41.15-2.18.46-.78.31-1.4.47-1.88.49-.72.03-1.44-.29-2.16-.96-.46-.4-1.03-1.09-1.72-2.07-.74-1.05-1.35-2.27-1.83-3.66-.51-1.5-.77-2.95-.77-4.35 0-1.61.39-2.95 1.18-4.01.78-1.06 1.79-1.61 3.03-1.64.6 0 1.39.18 2.38.55.98.37 1.62.55 1.9.55.21 0 .9-.22 2.08-.65 1.11-.4 2.05-.56 2.82-.5 2.09.17 3.66.99 4.71 2.47-1.87 1.13-2.79 2.71-2.77 4.74.02 1.58.59 2.9 1.72 3.94.51.49 1.11.87 1.79 1.14-.14.42-.3.84-.47 1.24z" />
            </svg>
          )}
        </button>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12px] font-medium text-[#E5484D]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Shared Quizo Auth Screen (Login & Create Account views)
 * Matches the two clean white-canvas reference screens with centered Quizo logo,
 * tilted '?' emblem, crisp white fields with vertical icon dividers, deep navy pill CTA,
 * rounded-square Google & Apple buttons, and bottom mode switcher.
 */
export function AuthScreen({ initialMode = "login" }) {
  const router = useRouter();
  const { toast } = useToast();
  const { authReady, isAuthenticated, redirectError } = useFirebaseAuth();

  const [mode, setMode] = useState(initialMode === "register" ? "register" : "login");
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(null);
  const [socialError, setSocialError] = useState("");

  // Redirect automatically to home dashboard if a persisted Firebase/Quizo session is active
  useEffect(() => {
    if (authReady && isAuthenticated && !loading && !socialLoading) {
      router.replace("/home");
    }
  }, [authReady, isAuthenticated, loading, socialLoading, router]);

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginErrors, setLoginErrors] = useState({});

  // Sign Up form state
  const [regForm, setRegForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [regErrors, setRegErrors] = useState({});

  const isLogin = mode === "login";

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    triggerHaptic("light");
    setMode(nextMode);
    try {
      window.history.replaceState(null, "", `/auth/?tab=${nextMode}`);
    } catch {
      // Safe fallback
    }
  };

  // Live validation checks
  const isLoginEmailValid = EMAIL_REGEX.test(loginEmail.trim());
  const isLoginPwdValid = loginPassword.length >= 6;

  const isRegNameValid = regForm.name.trim().length >= 2;
  const isRegEmailValid = EMAIL_REGEX.test(regForm.email.trim());
  const isRegPwdValid = regForm.password.length >= 6;
  const isRegConfirmValid =
    regForm.confirmPassword.length >= 6 && regForm.confirmPassword === regForm.password;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!isLoginEmailValid) {
      nextErrors.email = "Enter a valid email address (e.g. you@example.com)";
    }
    if (!isLoginPwdValid) {
      nextErrors.password = "Password must be at least 6 characters";
    }
    setLoginErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      triggerHaptic("error");
      return;
    }

    setLoading(true);
    try {
      await authApi.login({ email: loginEmail, password: loginPassword });
      playSound("correct");
      triggerHaptic("success");
      toast({ title: "Welcome back!", description: "Signed in to Quizo.", variant: "success" });
      router.replace("/home");
    } catch (err) {
      triggerHaptic("error");
      toast({ title: "Login failed", description: err.message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!isRegNameValid) {
      nextErrors.name = "Enter your full name";
    }
    if (!isRegEmailValid) {
      nextErrors.email = "Enter a valid email address (e.g. you@example.com)";
    }
    if (!isRegPwdValid) {
      nextErrors.password = "Use at least 6 characters";
    }
    if (!regForm.confirmPassword || regForm.confirmPassword !== regForm.password) {
      nextErrors.confirmPassword = "Passwords do not match";
    }
    setRegErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      triggerHaptic("error");
      return;
    }

    setLoading(true);
    try {
      await authApi.signup(regForm);
      playSound("correct");
      triggerHaptic("success");
      toast({
        title: "Account Created!",
        description: `Welcome to Quizo, ${regForm.name.trim()}.`,
        variant: "success",
      });
      router.replace("/home");
    } catch (err) {
      triggerHaptic("error");
      toast({ title: "Sign up failed", description: err.message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleSocialAuth = async (provider) => {
    if (loading || socialLoading) return;
    // Start Firebase popup synchronously inside the user tap gesture so mobile Chrome/Safari never block it
    const authPromise =
      provider === "Google" ? signInWithGoogleFirebase() : signInWithAppleFirebase();
    setSocialError("");
    setSocialLoading(provider);
    triggerHaptic("light");

    try {
      const authResult = await authPromise;

      // If browser blocked popup, Firebase initiated redirect flow
      if (authResult.redirected || !authResult.firebaseUser) {
        return;
      }

      const firebaseUser = authResult.firebaseUser;
      let firestoreProfile = extractFirebaseUserProfile(firebaseUser);
      let isNewUser = false;
      let firestoreWarning = "";

      try {
        const synced = await upsertFirestoreUserProfile(firebaseUser);
        firestoreProfile = synced.profile;
        isNewUser = synced.isNewUser;
      } catch (fsErr) {
        console.error("[Firestore] User profile write failed:", fsErr);
        firestoreWarning = formatFirebaseAuthError(fsErr, provider);
      }

      const sessionResult = await authApi.loginWithFirebase(firebaseUser, firestoreProfile);
      const userName = sessionResult?.user?.name || firestoreProfile?.name || "Learner";

      playSound("correct");
      triggerHaptic("success");

      if (firestoreWarning) {
        toast({
          title: `Signed in as ${userName}`,
          description: firestoreWarning,
          variant: "warning",
        });
      } else {
        toast({
          title: isNewUser ? `Welcome to Quizo, ${userName}!` : `Welcome back, ${userName}!`,
          description: `Signed in with ${provider}.`,
          variant: "success",
        });
      }

      router.replace("/home");
    } catch (err) {
      const message = formatFirebaseAuthError(err, provider);
      setSocialError(message);
      triggerHaptic("error");
      toast({
        title: `${provider} sign-in failed`,
        description: message,
        variant: "error",
      });
    } finally {
      setSocialLoading(null);
    }
  };

  return (
    <MobileShell className="bg-white">
      <div
        style={{
          "--token-brand-ink": "#0B2252",
          "--token-brand-ink-soft": "#0E295E",
          "--token-card-front": "#FFFFFF",
        }}
        className="relative flex min-h-dvh flex-col overflow-x-hidden bg-white px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]"
      >
        <CrispAuthWaves />

        {/* Top-left back arrow on Register view */}
        {!isLogin && (
          <button
            type="button"
            onClick={() => switchMode("login")}
            aria-label="Back to Login"
            className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-20 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-[#0B2252] transition hover:bg-[#EDF4FE] active:scale-95"
          >
            <ArrowLeft className="h-6 w-6 stroke-[2.2]" />
          </button>
        )}

        <div
          key={mode}
          className="auth-view-animate relative z-10 flex flex-1 flex-col items-center justify-center py-2"
        >
          {/* Centered Quizo Wordmark + Tagline + Tilted '?' Emblem */}
          <div className={isLogin ? "mt-1" : "mt-0"}>
            <QuizoLogo size="md" showSparks showTagline showEmblem />
          </div>

          {/* Centered Heading & Subtitle */}
          <div className="mt-4 text-center">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-[#0B2252]">
              {isLogin ? "Welcome Back!" : "Create Account"}
            </h1>
            <p className="mt-1.5 text-[14px] font-medium text-[#5E6B7E]">
              {isLogin
                ? "Login to continue your quiz journey"
                : "Join Quizo and start your learning journey"}
            </p>
          </div>

          {/* LOGIN FORM */}
          {isLogin ? (
            <form
              onSubmit={handleLoginSubmit}
              noValidate
              className="mt-6 w-full space-y-4.5"
            >
              <AuthField
                id="login-email"
                label="Email Address"
                icon={Mail}
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  if (loginErrors.email) setLoginErrors((p) => ({ ...p, email: "" }));
                }}
                error={loginErrors.email}
                isValid={isLoginEmailValid}
              />

              <div>
                <AuthField
                  id="login-password"
                  label="Password"
                  icon={Lock}
                  type="password"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (loginErrors.password) setLoginErrors((p) => ({ ...p, password: "" }));
                  }}
                  error={loginErrors.password}
                  isValid={isLoginPwdValid}
                />

                <div className="mt-2 flex justify-end">
                  <Link
                    href="/forgot-password"
                    className="text-[13.5px] font-semibold text-[#1E54B7] transition hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || Boolean(socialLoading)}
                className="auth-primary-btn mt-1 flex w-full items-center justify-center gap-2 rounded-full px-6 text-[16px] font-bold text-white disabled:opacity-60"
              >
                {loading && <Loader2 className="h-5 w-5 animate-spin" />}
                <span>Login</span>
                {!loading && <ArrowRight className="h-5 w-5 stroke-[2.3]" />}
              </button>
            </form>
          ) : (
            /* SIGN UP / CREATE ACCOUNT FORM */
            <form
              onSubmit={handleRegisterSubmit}
              noValidate
              className="mt-5 w-full space-y-4.5"
            >
              <AuthField
                id="signup-name"
                label="Full Name"
                icon={User}
                placeholder="Enter your full name"
                autoComplete="name"
                value={regForm.name}
                onChange={(e) => {
                  setRegForm((p) => ({ ...p, name: e.target.value }));
                  if (regErrors.name) setRegErrors((p) => ({ ...p, name: "" }));
                }}
                error={regErrors.name}
                isValid={isRegNameValid}
              />

              <AuthField
                id="signup-email"
                label="Email Address"
                icon={Mail}
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={regForm.email}
                onChange={(e) => {
                  setRegForm((p) => ({ ...p, email: e.target.value }));
                  if (regErrors.email) setRegErrors((p) => ({ ...p, email: "" }));
                }}
                error={regErrors.email}
                isValid={isRegEmailValid}
              />

              <AuthField
                id="signup-password"
                label="Password"
                icon={Lock}
                type="password"
                placeholder="Enter your password"
                autoComplete="new-password"
                value={regForm.password}
                onChange={(e) => {
                  setRegForm((p) => ({ ...p, password: e.target.value }));
                  if (regErrors.password) setRegErrors((p) => ({ ...p, password: "" }));
                }}
                error={regErrors.password}
                isValid={isRegPwdValid}
              />

              <AuthField
                id="signup-confirm-password"
                label="Confirm Password"
                icon={Lock}
                type="password"
                placeholder="Re-enter your password"
                autoComplete="new-password"
                value={regForm.confirmPassword}
                onChange={(e) => {
                  setRegForm((p) => ({ ...p, confirmPassword: e.target.value }));
                  if (regErrors.confirmPassword) {
                    setRegErrors((p) => ({ ...p, confirmPassword: "" }));
                  }
                }}
                error={regErrors.confirmPassword}
                isValid={isRegConfirmValid}
              />

              <button
                type="submit"
                disabled={loading || Boolean(socialLoading)}
                className="auth-primary-btn mt-2 flex w-full items-center justify-center gap-2 rounded-full px-6 text-[16px] font-bold text-white disabled:opacity-60"
              >
                {loading && <Loader2 className="h-5 w-5 animate-spin" />}
                <span>Sign Up</span>
                {!loading && <ArrowRight className="h-5 w-5 stroke-[2.3]" />}
              </button>
            </form>
          )}

          {/* Social Login Row */}
          <SocialAuthRow
            dividerText={isLogin ? "Or continue with" : "Or sign up with"}
            onSelect={handleSocialAuth}
            loadingProvider={socialLoading}
            disabled={loading || Boolean(socialLoading)}
            errorMessage={socialError || redirectError}
          />

          {/* Bottom Account Switcher */}
          <p className="mt-6 text-center text-[14px] font-medium text-[#5E6B7E]">
            {isLogin ? "Don\u2019t have an account? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => switchMode(isLogin ? "register" : "login")}
              className="cursor-pointer font-bold text-[#1E54B7] underline decoration-[#1E54B7]/60 underline-offset-4 transition hover:text-[#0E3278]"
            >
              {isLogin ? "Sign Up" : "Login"}
            </button>
          </p>
        </div>
      </div>
    </MobileShell>
  );
}
