import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { DailyReminderWatcher } from "@/components/DailyReminderWatcher";
import { FirebaseAnalytics } from "@/components/FirebaseAnalytics";
import { FirebaseAuthProvider } from "@/components/FirebaseAuthProvider";

// Single font family matching Reference Image 4 (geometric-humanist with double-story 'a')
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata = {
  title: "Quizo — Learn. Play. Excel.",
  description: "Interactive Training Quiz & Live Poll mobile application",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Quizo",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0A1D4D",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={plusJakarta.variable} suppressHydrationWarning>
      <body className="min-h-dvh antialiased selection:bg-[#94E200]/30">
        <ThemeProvider>
          <ToastProvider>
            <FirebaseAuthProvider>
              <DailyReminderWatcher />
              <FirebaseAnalytics />
              {children}
            </FirebaseAuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
