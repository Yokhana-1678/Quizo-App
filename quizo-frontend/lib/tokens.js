/**
 * Quizo Design Tokens
 * Single source of truth for colors, typography, spacing (4/8px grid), and radii.
 * Derived from the attached Quizo reference screens and Image 4 typography hierarchy.
 */

export const tokens = {
  fontFamily: {
    sans: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif",
  },

  typography: {
    screenTitle: { size: "22px", lineHeight: "28px", weight: 700, tracking: "-0.02em" },
    sectionTitle: { size: "17px", lineHeight: "24px", weight: 700, tracking: "-0.015em" },
    cardTitle: { size: "15px", lineHeight: "20px", weight: 600, tracking: "-0.01em" },
    body: { size: "14px", lineHeight: "20px", weight: 400, tracking: "0em" },
    caption: { size: "12px", lineHeight: "16px", weight: 500, tracking: "0em" },
    badge: { size: "11px", lineHeight: "14px", weight: 600, tracking: "0.02em" },
    statNumber: { size: "22px", lineHeight: "26px", weight: 700, tracking: "-0.02em" },
  },

  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    base: "16px",
    lg: "20px",
    xl: "24px",
    "2xl": "32px",
  },

  radius: {
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "20px",
    "2xl": "24px",
    pill: "9999px",
  },

  colors: {
    light: {
      canvas: "#F8F8F4",
      surface: "#FFFFFF",
      subtle: "#F1F3F6",
      border: "#E4E7EC",
      ink: "#14171F",
      inkSecondary: "#5A6475",
      inkMuted: "#8A94A6",
      navy: "#112A5C",
      blue: "#133A8A",
      plum: "#1D112D",
      orange: "#F5820D",
      lime: "#94E200",
      limeInk: "#1A1025",
    },
    dark: {
      canvas: "#0D111C",
      surface: "#161C2E",
      subtle: "#1F273D",
      border: "#27314A",
      ink: "#F8FAFC",
      inkSecondary: "#A7B3C9",
      inkMuted: "#76839E",
      navy: "#3B6FD8",
      blue: "#4F86F7",
      plum: "#291A3F",
      orange: "#FB923C",
      lime: "#9AE600",
      limeInk: "#11181C",
    },
    semantic: {
      success: "#15803D",
      successBg: "#DCFCE7",
      error: "#DC2626",
      errorBg: "#FEE2E2",
      warning: "#D97706",
      warningBg: "#FEF3C7",
      info: "#2563EB",
      infoBg: "#DBEAFE",
    },
  },
};
