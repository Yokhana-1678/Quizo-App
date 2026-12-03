"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { getDevicePreferences, saveDevicePreferences } from "@/lib/device";

const ThemeContext = createContext({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
  soundEnabled: true,
  setSoundEnabled: () => {},
  hapticsEnabled: true,
  setHapticsEnabled: () => {},
  pushEnabled: true,
  setPushEnabled: () => {},
});

const THEME_STORAGE_KEY = "quizo_theme_v1";
const listeners = new Set();

function emitStoreChange() {
  listeners.forEach((listener) => listener());
}

function subscribeStore(listener) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getThemeSnapshot() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getSoundSnapshot() {
  return getDevicePreferences().soundEnabled;
}

function getHapticsSnapshot() {
  return getDevicePreferences().hapticsEnabled;
}

function getPushSnapshot() {
  return getDevicePreferences().pushEnabled;
}

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribeStore, getThemeSnapshot, () => "light");
  const soundEnabled = useSyncExternalStore(subscribeStore, getSoundSnapshot, () => true);
  const hapticsEnabled = useSyncExternalStore(subscribeStore, getHapticsSnapshot, () => true);
  const pushEnabled = useSyncExternalStore(subscribeStore, getPushSnapshot, () => true);

  // Sync the 'dark' class on <html> whenever theme changes
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setTheme = (nextTheme) => {
    const resolved = nextTheme === "dark" ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch {
      // Ignore storage errors
    }
    emitStoreChange();
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const setSoundEnabled = (enabled) => {
    saveDevicePreferences({ soundEnabled: Boolean(enabled) });
    emitStoreChange();
  };

  const setHapticsEnabled = (enabled) => {
    saveDevicePreferences({ hapticsEnabled: Boolean(enabled) });
    emitStoreChange();
  };

  const setPushEnabled = (enabled) => {
    saveDevicePreferences({ pushEnabled: Boolean(enabled) });
    emitStoreChange();
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        soundEnabled,
        setSoundEnabled,
        hapticsEnabled,
        setHapticsEnabled,
        pushEnabled,
        setPushEnabled,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
