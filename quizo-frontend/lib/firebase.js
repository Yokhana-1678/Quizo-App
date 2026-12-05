import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  OAuthProvider,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBvuFFsraH2-eFzsiU7WEzVpkSK4irqbw0",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "quizo-app-d280f.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "quizo-app-d280f",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "quizo-app-d280f.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "465161320519",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:465161320519:web:d4a06e14ab301cd30c5962",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-7F1DS9V3DP",
};

// Initialize Firebase (singleton-safe for Next.js HMR & static export)
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Firebase Authentication & Cloud Firestore instances
// Explicitly configure IndexedDB + localStorage persistence and popup/redirect resolver
// so mobile browsers keep user gesture activation and persistent sessions reliably.
function createFirebaseAuth(firebaseApp) {
  if (typeof window === "undefined") {
    return getAuth(firebaseApp);
  }
  try {
    return initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    // Already initialized (e.g. during Next.js Fast Refresh)
    return getAuth(firebaseApp);
  }
}

export const auth = createFirebaseAuth(app);
export const db = getFirestore(app);

// Google Auth Provider configured for account selection + profile/email scopes
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("profile");
googleProvider.addScope("email");
googleProvider.setCustomParameters({ prompt: "select_account" });

// Apple Auth Provider (requires Apple Sign-In enabled in Firebase Console)
export const appleProvider = new OAuthProvider("apple.com");
appleProvider.addScope("email");
appleProvider.addScope("name");

let persistencePromise = null;

/**
 * Ensures Firebase Auth persists sessions across browser/app restarts.
 */
export function ensureAuthPersistence() {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fallback safely in restricted private-mode / WebView environments
    });
  }
  return persistencePromise;
}

let analyticsPromise = null;

/**
 * Safely initializes Firebase Analytics only in supported browser environments
 * (prevents SSR / static-export `window is not defined` errors).
 */
export function initFirebaseAnalytics() {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }
  if (!analyticsPromise) {
    analyticsPromise = isSupported()
      .then((supported) => (supported ? getAnalytics(app) : null))
      .catch(() => null);
  }
  return analyticsPromise;
}
