import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import { doc, getDoc, runTransaction, serverTimestamp } from "firebase/firestore";
import {
  appleProvider,
  auth,
  db,
  ensureAuthPersistence,
  googleProvider,
} from "./firebase";

const USERS_COLLECTION = "users";

/**
 * Extracts normalized identity fields from a Firebase User object.
 */
export function extractFirebaseUserProfile(firebaseUser) {
  if (!firebaseUser) return null;
  const email = (firebaseUser.email || "").trim().toLowerCase();
  const fallbackName = email ? email.split("@")[0].replace(/[._-]+/g, " ") : "Quizo Learner";
  const name = (firebaseUser.displayName || fallbackName).trim();

  return {
    uid: firebaseUser.uid,
    name,
    email,
    photoURL: firebaseUser.photoURL || "",
    avatarUrl: firebaseUser.photoURL || "",
    providerId: firebaseUser.providerData?.[0]?.providerId || "google.com",
  };
}

/**
 * Maps Firebase Auth & Firestore error codes to actionable, user-friendly messages.
 */
export function formatFirebaseAuthError(err, providerLabel = "Google") {
  const code = err?.code || "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return `${providerLabel} sign-in was cancelled before completing.`;
    case "auth/cancelled-popup-request":
      return "Another sign-in window is already open. Please finish or close it first.";
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in popup. Redirecting to continue sign-in...";
    case "auth/operation-not-allowed":
      return `${providerLabel} Sign-In is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method.`;
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase. Check your internet connection and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using a different sign-in method.";
    case "auth/user-disabled":
      return "This account has been disabled. Please contact support.";
    case "auth/invalid-api-key":
    case "auth/configuration-not-found":
      return "Firebase Authentication is not configured for this project. Verify Firebase Console settings.";
    case "permission-denied":
      return "Cloud Firestore denied access to save your profile. Check Firestore security rules for /users/{uid}.";
    case "failed-precondition":
    case "not-found":
      return "Cloud Firestore database is not initialized yet in Firebase Console.";
    default:
      return err?.message || `Could not complete ${providerLabel} sign-in. Please try again.`;
  }
}

/**
 * Atomically creates a Firestore user document at `users/{uid}` for first-time users,
 * or updates `lastLoginAt` & missing profile fields for returning users.
 * Keying strictly by Firebase UID inside a Firestore transaction prevents duplicate profiles.
 */
export async function upsertFirestoreUserProfile(firebaseUser) {
  const baseProfile = extractFirebaseUserProfile(firebaseUser);
  if (!baseProfile?.uid) {
    throw new Error("Missing Firebase UID for user profile sync.");
  }

  const userRef = doc(db, USERS_COLLECTION, baseProfile.uid);

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);

    if (!snap.exists()) {
      const newDoc = {
        uid: baseProfile.uid,
        name: baseProfile.name,
        email: baseProfile.email,
        photoURL: baseProfile.photoURL,
        provider: baseProfile.providerId,
        role: "learner",
        department: "Learner",
        rollNo: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      tx.set(userRef, newDoc);
      return {
        isNewUser: true,
        profile: {
          ...baseProfile,
          department: "Learner",
          rollNo: "",
        },
      };
    }

    const existing = snap.data() || {};
    const updates = {
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (baseProfile.email && existing.email !== baseProfile.email) {
      updates.email = baseProfile.email;
    }
    if (baseProfile.photoURL && existing.photoURL !== baseProfile.photoURL) {
      updates.photoURL = baseProfile.photoURL;
    }
    if (!existing.name && baseProfile.name) {
      updates.name = baseProfile.name;
    }

    tx.set(userRef, updates, { merge: true });

    return {
      isNewUser: false,
      profile: {
        uid: baseProfile.uid,
        name: existing.name || baseProfile.name,
        email: existing.email || baseProfile.email,
        photoURL: baseProfile.photoURL || existing.photoURL || "",
        avatarUrl: baseProfile.photoURL || existing.photoURL || "",
        providerId: existing.provider || baseProfile.providerId,
        department: existing.department || "",
        rollNo: existing.rollNo || "",
      },
    };
  });

  return result;
}

/**
 * Fetches an existing Firestore user document at `users/{uid}` (used when restoring sessions).
 */
export async function getFirestoreUserProfile(uid) {
  if (!uid) return null;
  const userRef = doc(db, USERS_COLLECTION, uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  return {
    uid: data.uid || uid,
    name: data.name || "",
    email: data.email || "",
    photoURL: data.photoURL || "",
    avatarUrl: data.photoURL || "",
    providerId: data.provider || "google.com",
    department: data.department || "",
    rollNo: data.rollNo || "",
  };
}

/**
 * Starts real Google Authentication via Firebase Auth.
 * Uses popup flow on desktop/mobile web and automatically falls back to redirect if popups are blocked.
 */
export async function signInWithGoogleFirebase() {
  await ensureAuthPersistence();
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    return {
      redirected: false,
      firebaseUser: credential.user,
    };
  } catch (err) {
    if (err?.code === "auth/popup-blocked") {
      await signInWithRedirect(auth, googleProvider);
      return {
        redirected: true,
        firebaseUser: null,
      };
    }
    throw err;
  }
}

/**
 * Starts real Apple Authentication via Firebase Auth (requires Apple Sign-In configured in Firebase Console).
 */
export async function signInWithAppleFirebase() {
  await ensureAuthPersistence();
  try {
    const credential = await signInWithPopup(auth, appleProvider);
    return {
      redirected: false,
      firebaseUser: credential.user,
    };
  } catch (err) {
    if (err?.code === "auth/popup-blocked") {
      await signInWithRedirect(auth, appleProvider);
      return {
        redirected: true,
        firebaseUser: null,
      };
    }
    throw err;
  }
}

/**
 * Resolves any pending Firebase OAuth redirect result after returning from a redirect login.
 */
export async function consumeFirebaseRedirectResult() {
  await ensureAuthPersistence();
  const result = await getRedirectResult(auth);
  return result?.user || null;
}

/**
 * Signs out of Firebase Authentication cleanly.
 */
export async function signOutFirebase() {
  try {
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // Ignore transient sign-out errors
  }
}
