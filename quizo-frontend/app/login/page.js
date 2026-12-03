"use client";

import { AuthScreen } from "../auth/AuthScreen";

/** Direct Login Route (/login) */
export default function LoginPage() {
  return <AuthScreen initialMode="login" />;
}
