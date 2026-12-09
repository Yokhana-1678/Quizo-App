/**
 * Safe Device Helpers (Capacitor + Web Fallbacks)
 * Works smoothly inside Android Capacitor WebView and standard browsers.
 */

const SETTINGS_KEY = "quizo_preferences";

export function getDevicePreferences() {
  if (typeof window === "undefined") {
    return { soundEnabled: true, hapticsEnabled: true, pushEnabled: true };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { soundEnabled: true, hapticsEnabled: true, pushEnabled: true };
    const parsed = JSON.parse(raw);
    return {
      soundEnabled: parsed.soundEnabled !== false,
      hapticsEnabled: parsed.hapticsEnabled !== false,
      pushEnabled: parsed.pushEnabled !== false,
    };
  } catch {
    return { soundEnabled: true, hapticsEnabled: true, pushEnabled: true };
  }
}

export function saveDevicePreferences(prefs) {
  if (typeof window === "undefined") return;
  try {
    const current = getDevicePreferences();
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...prefs }));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Trigger haptic feedback via Capacitor Haptics plugin if present,
 * falling back safely to navigator.vibrate on mobile browsers.
 */
export async function triggerHaptic(style = "light") {
  if (typeof window === "undefined") return;
  const { hapticsEnabled } = getDevicePreferences();
  if (!hapticsEnabled) return;

  try {
    const capHaptics = window.Capacitor?.Plugins?.Haptics;
    if (capHaptics) {
      if (style === "success" || style === "warning" || style === "error") {
        const map = { success: "SUCCESS", warning: "WARNING", error: "ERROR" };
        await capHaptics.notification({ type: map[style] });
      } else {
        const impactMap = { light: "LIGHT", medium: "MEDIUM", heavy: "HEAVY" };
        await capHaptics.impact({ style: impactMap[style] || "LIGHT" });
      }
      return;
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      const patternMap = {
        light: 12,
        medium: 24,
        heavy: 38,
        success: [15, 35, 25],
        warning: [20, 30, 20],
        error: [35, 30, 35],
      };
      navigator.vibrate(patternMap[style] || 12);
    }
  } catch {
    // Safe no-op when vibration is blocked or unsupported
  }
}

let audioCtx = null;

/**
 * Play subtle UI sound effects using Web Audio API (no external audio files needed).
 */
export function playSound(type = "tap") {
  if (typeof window === "undefined") return;
  const { soundEnabled } = getDevicePreferences();
  if (!soundEnabled) return;

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const playTone = (freq, duration, delay = 0, gainVal = 0.06, oscType = "sine") => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    if (type === "tap") {
      playTone(540, 0.06, 0, 0.04);
    } else if (type === "tick") {
      playTone(880, 0.05, 0, 0.035, "triangle");
    } else if (type === "correct") {
      playTone(523.25, 0.12, 0, 0.06);
      playTone(659.25, 0.16, 0.09, 0.07);
    } else if (type === "incorrect" || type === "wrong") {
      playTone(260, 0.14, 0, 0.06, "triangle");
      playTone(196, 0.18, 0.1, 0.06, "triangle");
    } else if (type === "complete") {
      playTone(523.25, 0.12, 0, 0.06);
      playTone(659.25, 0.12, 0.1, 0.06);
      playTone(783.99, 0.24, 0.2, 0.07);
    }
  } catch {
    // Safe fallback if browser blocks autoplay audio
  }
}

/**
 * Copy text to clipboard with fallback for older mobile WebViews.
 */
export async function copyToClipboard(text) {
  if (typeof window === "undefined") return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Trigger native share sheet when available, otherwise copies share text.
 */
export async function shareSession({ title, text, url }) {
  if (typeof window === "undefined") return { method: "none" };
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return { method: "share" };
    }
  } catch (err) {
    if (err?.name === "AbortError") return { method: "cancelled" };
  }
  const copied = await copyToClipboard(url ? `${text} ${url}` : text);
  return { method: copied ? "copied" : "none" };
}
