"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Plus, Trophy, User } from "lucide-react";
import { triggerHaptic } from "@/lib/device";

/**
 * BottomNav — Floating White Pill Bar matching Image 1:
 * Home | Explore | Raised Orange '+' Circle | Ranking | Profile
 * Active state features vibrant Quizo orange fill + crisp bottom orange pill bar.
 */
export function BottomNav() {
  const pathname = usePathname();

  const isActive = (href) => {
    if (href === "/explore") {
      return (
        pathname === "/explore" ||
        pathname === "/explore/" ||
        pathname?.startsWith("/daily-challenge") ||
        pathname?.startsWith("/battle") ||
        pathname?.startsWith("/saved")
      );
    }
    return pathname === href || pathname === `${href}/`;
  };

  return (
    <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-107.5 -translate-x-1/2 px-3 pb-3 safe-bottom">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto relative grid grid-cols-5 items-center rounded-full border border-[#E8EEF7] bg-white/98 px-2 py-1.5 shadow-[0_10px_30px_rgba(15,31,77,0.13)] backdrop-blur-md dark:border-[#2A3654] dark:bg-[#161C2E]/98 dark:shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
      >
        <NavItem
          href="/home"
          icon={Home}
          label="Home"
          active={isActive("/home")}
          filledWhenActive
        />
        <NavItem
          href="/explore"
          icon={Compass}
          label="Explore"
          active={isActive("/explore")}
        />

        {/* Center Raised Circular Orange '+' Action Button */}
        <div className="flex justify-center">
          <Link
            href="/create"
            onClick={() => triggerHaptic("medium")}
            aria-label="Create Quiz or Poll"
            className="flex h-14 w-14 -translate-y-1.5 items-center justify-center rounded-full bg-[#FF7A00] text-white shadow-[0_8px_22px_rgba(255,122,0,0.42)] ring-4 ring-white transition duration-150 hover:scale-105 hover:bg-[#EA6B00] active:scale-95 dark:ring-[#161C2E]"
          >
            <Plus className="h-7 w-7 stroke-[2.6]" />
          </Link>
        </div>

        <NavItem
          href="/ranking"
          icon={Trophy}
          label="Ranking"
          active={isActive("/ranking")}
        />
        <NavItem
          href="/profile"
          icon={User}
          label="Profile"
          active={isActive("/profile")}
        />
      </nav>
    </div>
  );
}

function NavItem({ href, icon: Icon, label, active, filledWhenActive = false }) {
  return (
    <Link
      href={href}
      onClick={() => triggerHaptic("light")}
      className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11.5px] font-bold transition duration-150 active:scale-95 ${
        active
          ? "text-[#FF7A00]"
          : "text-[#0F1F4D] hover:text-[#FF7A00] dark:text-[#CBD5E1] dark:hover:text-[#FF8A1F]"
      }`}
    >
      <Icon
        className={`h-5.5 w-5.5 transition-colors ${
          active
            ? filledWhenActive
              ? "fill-[#FF7A00] stroke-[#FF7A00] stroke-[2]"
              : "stroke-[#FF7A00] stroke-[2.3]"
            : "stroke-current stroke-[1.9]"
        }`}
      />
      <span className="leading-none">{label}</span>

      {/* Active Bottom Orange Indicator Bar */}
      {active && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-[#FF7A00]"
        />
      )}
    </Link>
  );
}
