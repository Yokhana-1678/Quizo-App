"use client";

import { AuthScreen } from "../auth/AuthScreen";

/** Direct Sign Up Route (/signup) */
export default function SignupPage() {
  return <AuthScreen initialMode="register" />;
}
