"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, ensureAuthPersistence } from "@/lib/firebase";
import {
  consumeFirebaseRedirectResult,
  extractFirebaseUserProfile,
  getFirestoreUserProfile,
  upsertFirestoreUserProfile,
} from "@/lib/firebaseAuth";
import { authApi } from "@/lib/api";

const FirebaseAuthContext = createContext({
  firebaseUser: null,
  profile: null,
  authReady: false,
  isAuthenticated: false,
  redirectError: "",
});

/**
 * Maintains persistent Firebase Authentication sessions across page reloads
 * and app reopens, syncs Firestore `users/{uid}` profiles, and resolves any
 * OAuth redirect login results.
 */
export function FirebaseAuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasEmailSession, setHasEmailSession] = useState(false);
  const [redirectError, setRedirectError] = useState("");

  useEffect(() => {
    let active = true;

    ensureAuthPersistence();

    // Handle returning from signInWithRedirect (when browser blocks popups)
    consumeFirebaseRedirectResult()
      .then(async (redirectUser) => {
        if (!active || !redirectUser) return;
        let firestoreProfile = extractFirebaseUserProfile(redirectUser);
        try {
          const synced = await upsertFirestoreUserProfile(redirectUser);
          firestoreProfile = synced.profile;
        } catch (err) {
          console.error("[Firestore] Failed to sync profile after redirect:", err);
        }
        await authApi.loginWithFirebase(redirectUser, firestoreProfile).catch((err) => {
          console.error("[Quizo Auth] Backend sync after redirect failed:", err);
        });
      })
      .catch((err) => {
        if (!active) return;
        setRedirectError(err?.message || "");
      });

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;

      if (!currentUser) {
        setFirebaseUser(null);
        setProfile(null);
        setHasEmailSession(authApi.hasStoredSession());
        setAuthReady(true);
        return;
      }

      setFirebaseUser(currentUser);
      let resolvedProfile = extractFirebaseUserProfile(currentUser);

      try {
        const existingDoc = await getFirestoreUserProfile(currentUser.uid);
        if (existingDoc) {
          resolvedProfile = {
            ...resolvedProfile,
            ...existingDoc,
            photoURL: resolvedProfile.photoURL || existingDoc.photoURL || "",
            avatarUrl: resolvedProfile.photoURL || existingDoc.photoURL || "",
          };
        } else {
          const created = await upsertFirestoreUserProfile(currentUser);
          resolvedProfile = created.profile;
        }
      } catch (err) {
        console.warn("[Firestore] Could not read/create user profile on session restore:", err?.code || err?.message);
      }

      try {
        const synced = await authApi.syncRestoredFirebaseSession(currentUser, resolvedProfile);
        if (active && synced?.user) {
          resolvedProfile = { ...resolvedProfile, ...synced.user };
        }
      } catch (err) {
        console.warn("[Quizo Auth] Session sync warning:", err?.message);
      }

      if (!active) return;
      setProfile(resolvedProfile);
      setHasEmailSession(true);
      setAuthReady(true);
    });

    const syncEmailSession = () => {
      if (!active) return;
      setHasEmailSession(authApi.hasStoredSession());
    };

    window.addEventListener("quizo-auth-changed", syncEmailSession);
    window.addEventListener("storage", syncEmailSession);

    return () => {
      active = false;
      window.removeEventListener("quizo-auth-changed", syncEmailSession);
      window.removeEventListener("storage", syncEmailSession);
      unsubscribe();
    };
  }, []);

  const isAuthenticated = Boolean(firebaseUser) || hasEmailSession;

  return (
    <FirebaseAuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        isAuthenticated,
        redirectError,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  return useContext(FirebaseAuthContext);
}
