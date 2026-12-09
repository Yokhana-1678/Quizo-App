"use client";

import { useState } from "react";

/**
 * Avatar
 * User portrait supporting real profile photo URLs (e.g. Google Sign-In photoURL)
 * with graceful initials fallback and optional live/ready ring.
 */
const PALETTE = [
  "bg-[#DCE8FF] text-[#112A5C]",
  "bg-[#ECF9D4] text-[#284B00]",
  "bg-[#EDE9FE] text-[#4C1D95]",
  "bg-[#FFF3E6] text-[#9A3412]",
  "bg-[#DCFCE7] text-[#14532D]",
];

export function Avatar({ name = "User", src = "", size = "md", online = false, className = "" }) {
  const [failedSrc, setFailedSrc] = useState("");
  const safeName = String(name || "User");

  const initials = safeName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const colorIdx =
    safeName.split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PALETTE.length;

  const sizes = {
    xs: "h-7 w-7 text-[11px]",
    sm: "h-9 w-9 text-[12px]",
    md: "h-11 w-11 text-[14px]",
    lg: "h-14 w-14 text-[18px]",
    xl: "h-18 w-18 text-[22px]",
  };

  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name || "User avatar"}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className={`rounded-full object-cover ring-2 ring-surface ${sizes[size] || sizes.md}`}
        />
      ) : (
        <div
          className={`flex items-center justify-center rounded-full font-bold ring-2 ring-surface ${
            sizes[size] || sizes.md
          } ${PALETTE[colorIdx]}`}
        >
          {initials || "U"}
        </div>
      )}
      {online && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#22C55E] ring-2 ring-surface"
        />
      )}
    </div>
  );
}
