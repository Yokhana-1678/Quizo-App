"use client";

/**
 * Cohesive Flat-Modern Vector Illustrations for Quizo Onboarding
 * Matches the crisp navy (#0E275B), vibrant orange (#F58216), and soft pale-blue (#DCEAFD)
 * editorial illustration style with botanical background leaves and grounded floor shadows.
 */

/** Shared soft pale-blue background leaves & ground shadow so all 3 slides feel unified */
function BotanicalBackdrop() {
  return (
    <g aria-hidden="true">
      {/* Grounded soft horizontal shadow */}
      <ellipse cx="160" cy="236" rx="118" ry="11" fill="#EAF2FC" />

      {/* Left botanical pale-blue leaves */}
      <path
        d="M 102 222 C 62 198 44 156 54 134 C 76 142 104 176 112 220 Z"
        fill="#E0EDFD"
      />
      <path
        d="M 116 218 C 88 184 78 136 94 114 C 114 128 124 172 122 218 Z"
        fill="#D6E6FC"
      />

      {/* Right botanical pale-blue leaves */}
      <path
        d="M 218 220 C 254 198 274 162 268 138 C 246 144 222 174 210 218 Z"
        fill="#E0EDFD"
      />
      <path
        d="M 206 216 C 232 184 246 142 232 118 C 212 132 200 172 202 216 Z"
        fill="#D6E6FC"
      />
    </g>
  );
}

/**
 * Slide 1: "Learn. Play. Excel."
 * Faithful vector recreation of the reference onboarding illustration:
 * tilted navy-framed quiz tablet with '?' and A/B/C options, graduation cap with golden tassel,
 * 3 orange sparks, stacked navy & orange books, and a navy/orange stopwatch.
 */
export function LiveQuizIllustration() {
  return (
    <svg
      viewBox="0 0 320 260"
      className="h-full max-h-68 w-auto max-w-full"
      fill="none"
      role="img"
      aria-label="Quiz tablet with graduation cap, stacked study books, and stopwatch"
    >
      <defs>
        <linearGradient id="ob1-navy" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#163575" />
          <stop offset="100%" stopColor="#0C214E" />
        </linearGradient>
        <linearGradient id="ob1-orange" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFA226" />
          <stop offset="100%" stopColor="#F27A10" />
        </linearGradient>
      </defs>

      <BotanicalBackdrop />

      {/* 3 bright orange accent sparks at top-right */}
      <g stroke="url(#ob1-orange)" strokeWidth="6" strokeLinecap="round">
        <line x1="230" y1="68" x2="235" y2="52" />
        <line x1="241" y1="78" x2="255" y2="68" />
        <line x1="244" y1="92" x2="260" y2="91" />
      </g>

      {/* Tilted Navy-Framed Quiz Tablet */}
      <g transform="rotate(6 160 132)">
        {/* Outer navy body */}
        <rect x="102" y="46" width="118" height="176" rx="22" fill="url(#ob1-navy)" />
        {/* Crisp white inner display */}
        <rect x="111" y="55" width="100" height="158" rx="14" fill="#FFFFFF" />

        {/* Large Bold '?' at top of tablet screen */}
        <path
          d="M 149 85 C 149 77 154.5 72.5 162 72.5 C 169.5 72.5 174 77 174 83.2 C 174 88.2 170.5 91.2 166 93.8 C 163 95.5 161.5 97.5 161.5 101.2"
          stroke="#0E275B"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <circle cx="161.5" cy="112.5" r="4.5" fill="#0E275B" />

        {/* Option Row A (highlighted blue A circle) */}
        <rect x="122" y="128" width="78" height="22" rx="11" fill="#F1F5FC" />
        <circle cx="134" cy="139" r="9.5" fill="#2A6CD9" />
        <text x="134" y="142.8" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">
          A
        </text>
        <rect x="150" y="135.5" width="40" height="7" rx="3.5" fill="#D9E4F4" />

        {/* Option Row B */}
        <rect x="122" y="156" width="78" height="22" rx="11" fill="#F1F5FC" />
        <circle cx="134" cy="167" r="9.5" fill="#DCE8FA" />
        <text x="134" y="170.8" textAnchor="middle" fill="#0E275B" fontSize="11" fontWeight="800">
          B
        </text>
        <rect x="150" y="163.5" width="40" height="7" rx="3.5" fill="#D9E4F4" />

        {/* Option Row C */}
        <rect x="122" y="184" width="78" height="22" rx="11" fill="#F1F5FC" />
        <circle cx="134" cy="195" r="9.5" fill="#DCE8FA" />
        <circle cx="134" cy="195" r="4.2" fill="#0E275B" />
        <rect x="150" y="191.5" width="38" height="7" rx="3.5" fill="#D9E4F4" />
      </g>

      {/* Graduation Cap perched on top-left corner of tablet */}
      <g transform="translate(74, 24) rotate(-14 48 34)">
        {/* Cap base skullcap */}
        <path
          d="M 22 36 L 26 56 C 36 62 58 62 68 56 L 72 36 Z"
          fill="#0E2452"
        />
        {/* Mortarboard diamond top */}
        <path
          d="M 2 34 L 47 14 L 92 34 L 47 52 Z"
          fill="#1B3C82"
          stroke="#0E2452"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Golden tassel cord + tassel */}
        <circle cx="47" cy="33" r="3.2" fill="#FBBF24" />
        <path
          d="M 47 33 L 16 44 L 12 66"
          stroke="#F59E0B"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 12 64 L 7 78 C 10 81 14 81 17 78 Z"
          fill="#F59E0B"
        />
      </g>

      {/* Stack of 2 Books at bottom-left */}
      <g transform="translate(36, 174)">
        {/* Bottom Orange Book */}
        <path
          d="M 10 34 L 62 26 L 82 36 L 82 54 L 30 62 L 10 52 Z"
          fill="url(#ob1-orange)"
        />
        {/* Bottom book white pages */}
        <path
          d="M 14 39 L 54 47 L 54 57 L 14 49 Z"
          fill="#FFFFFF"
        />
        <line x1="17" y1="44" x2="50" y2="51" stroke="#F8C89B" strokeWidth="1.5" strokeLinecap="round" />

        {/* Top Navy Book */}
        <path
          d="M 16 14 L 68 6 L 88 18 L 88 33 L 38 41 L 16 29 Z"
          fill="url(#ob1-navy)"
        />
        {/* Top book white pages */}
        <path
          d="M 38 27 L 83 20 L 83 30 L 38 37 Z"
          fill="#FFFFFF"
        />
        <line x1="42" y1="31.5" x2="78" y2="26" stroke="#C8D7EE" strokeWidth="1.5" strokeLinecap="round" />
      </g>

      {/* Circular Stopwatch at bottom-right */}
      <g transform="translate(206, 154)">
        {/* Top button + stem */}
        <rect x="28" y="4" width="16" height="6" rx="3" fill="#0E275B" />
        <rect x="33" y="10" width="6" height="7" fill="#0E275B" />
        {/* Side angled button */}
        <rect
          x="56"
          y="15"
          width="8"
          height="5"
          rx="2.5"
          transform="rotate(38 56 15)"
          fill="#0E275B"
        />
        {/* Outer stopwatch bezel & white dial */}
        <circle cx="36" cy="48" r="32" fill="#FFFFFF" stroke="#0E275B" strokeWidth="6.5" />
        {/* Subtle dial ticks */}
        <line x1="36" y1="22" x2="36" y2="25" stroke="#CBD8EC" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="62" y1="48" x2="59" y2="48" stroke="#CBD8EC" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="36" y1="74" x2="36" y2="71" stroke="#CBD8EC" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="10" y1="48" x2="13" y2="48" stroke="#CBD8EC" strokeWidth="2.5" strokeLinecap="round" />
        {/* Vibrant orange stopwatch hands */}
        <line x1="36" y1="48" x2="41" y2="33" stroke="#F58216" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="36" y1="48" x2="51" y2="46" stroke="#F58216" strokeWidth="4.2" strokeLinecap="round" />
        <circle cx="36" cy="48" r="3.6" fill="#F58216" />
      </g>
    </svg>
  );
}

/** Slide 2: "Vote in Live Polls." — Cohesive poll board with emerald high & orange medium bars */
export function LivePollIllustration({ isActive }) {
  return (
    <svg
      viewBox="0 0 320 260"
      className="h-full max-h-68 w-auto max-w-full"
      fill="none"
      role="img"
      aria-label="Live poll card showing animated rising vote percentage bars"
    >
      <defs>
        <linearGradient id="ob2-green" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
        <linearGradient id="ob2-orange" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFA226" />
          <stop offset="100%" stopColor="#F27A10" />
        </linearGradient>
        <linearGradient id="ob2-blue" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      <BotanicalBackdrop />

      {/* Main Navy-Bordered Poll Board */}
      <rect
        x="46"
        y="46"
        width="228"
        height="172"
        rx="24"
        fill="#FFFFFF"
        stroke="#0E275B"
        strokeWidth="5.5"
      />

      {/* Live Poll Header Row */}
      <rect x="64" y="64" width="84" height="24" rx="12" fill="#DCFCE7" />
      <circle cx="77" cy="76" r="4" fill="#16A34A" />
      <text x="111" y="79.5" textAnchor="middle" fill="#15803D" fontSize="10" fontWeight="800">
        LIVE POLL
      </text>
      <text x="252" y="79.5" textAnchor="end" fill="#64748B" fontSize="10.5" fontWeight="700">
        48 votes
      </text>

      {/* Bar 1 — High Rating (Emerald Green) */}
      <rect x="64" y="102" width="190" height="28" rx="12" fill="#E8FAEE" />
      <rect
        x="64"
        y="102"
        width="140"
        height="28"
        rx="12"
        fill="url(#ob2-green)"
        className={isActive ? "ob-bar-grow-1" : ""}
      />
      <text x="78" y="120" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
        Hands-on Lab
      </text>
      <text x="244" y="120" textAnchor="end" fill="#15803D" fontSize="11.5" fontWeight="800">
        74%
      </text>

      {/* Bar 2 — Medium Rating (Contrasting Orange) */}
      <rect x="64" y="138" width="190" height="28" rx="12" fill="#FFF3E6" />
      <rect
        x="64"
        y="138"
        width="94"
        height="28"
        rx="12"
        fill="url(#ob2-orange)"
        className={isActive ? "ob-bar-grow-2" : ""}
      />
      <text x="78" y="156" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
        Case Study
      </text>
      <text x="244" y="156" textAnchor="end" fill="#C25E00" fontSize="11.5" fontWeight="800">
        48%
      </text>

      {/* Bar 3 — Lower Rating (Royal Blue) */}
      <rect x="64" y="174" width="190" height="24" rx="11" fill="#EFF5FF" />
      <rect
        x="64"
        y="174"
        width="50"
        height="24"
        rx="11"
        fill="url(#ob2-blue)"
        className={isActive ? "ob-bar-grow-3" : ""}
      />
      <text x="244" y="190" textAnchor="end" fill="#1D4ED8" fontSize="11" fontWeight="800">
        22%
      </text>

      {/* Floating Emerald Confirmed Badge */}
      <g transform="translate(242, 26)">
        <circle cx="20" cy="20" r="20" fill="url(#ob2-green)" stroke="#FFFFFF" strokeWidth="4" />
        <path
          d="M 12 20 L 17.5 25.5 L 28.5 14.5"
          stroke="#FFFFFF"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/** Slide 3: "Climb the Top." — Cohesive podium with crown, avatars, stars & confetti */
export function LeaderboardIllustration() {
  return (
    <svg
      viewBox="0 0 320 260"
      className="h-full max-h-68 w-auto max-w-full"
      fill="none"
      role="img"
      aria-label="Leaderboard podium with top 3 winners, avatars, glowing crown, and confetti"
    >
      <defs>
        <linearGradient id="ob3-first" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#194294" />
          <stop offset="100%" stopColor="#0C2252" />
        </linearGradient>
        <linearGradient id="ob3-second" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4A89F3" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="ob3-third" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFA226" />
          <stop offset="100%" stopColor="#F27A10" />
        </linearGradient>
        <linearGradient id="ob3-crown" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="100%" stopColor="#F58216" />
        </linearGradient>
        <radialGradient id="ob3-crown-aura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFC83D" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FFC83D" stopOpacity="0" />
        </radialGradient>
      </defs>

      <BotanicalBackdrop />

      {/* Confetti & Stars */}
      <rect x="48" y="50" width="12" height="5" rx="2.5" transform="rotate(-26 48 50)" fill="#F58216" />
      <rect x="260" y="56" width="12" height="5" rx="2.5" transform="rotate(24 260 56)" fill="#22C55E" />
      <path d="M 96 42 L 99 49 L 106 52 L 99 55 L 96 62 L 93 55 L 86 52 L 93 49 Z" fill="#F59E0B" />
      <path d="M 228 34 L 230.5 40 L 236.5 42.5 L 230.5 45 L 228 51 L 225.5 45 L 219.5 42.5 L 225.5 40 Z" fill="#2A6CD9" />

      {/* Glowing Crown above #1 */}
      <circle cx="160" cy="36" r="28" fill="url(#ob3-crown-aura)" className="ob-crown-glow" />
      <path
        d="M 136 46 L 142 24 L 160 35 L 178 24 L 184 46 Z"
        fill="url(#ob3-crown)"
        stroke="#E06800"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="142" cy="21" r="3" fill="#F59E0B" />
      <circle cx="160" cy="18" r="3.6" fill="#F59E0B" />
      <circle cx="178" cy="21" r="3" fill="#F59E0B" />

      {/* Avatars */}
      <circle cx="160" cy="74" r="20" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="3.5" />
      <circle cx="160" cy="70" r="6.5" fill="#0E275B" />
      <path d="M 148 85 C 150 78 154 76 160 76 C 166 76 170 78 172 85" fill="#0E275B" />

      <circle cx="80" cy="118" r="17" fill="#FFFFFF" stroke="#4A89F3" strokeWidth="3" />
      <circle cx="80" cy="114" r="5.5" fill="#2563EB" />
      <path d="M 70 127 C 72 121 75 119 80 119 C 85 119 88 121 90 127" fill="#2563EB" />

      <circle cx="240" cy="132" r="17" fill="#FFFFFF" stroke="#FFA226" strokeWidth="3" />
      <circle cx="240" cy="128" r="5.5" fill="#F27A10" />
      <path d="M 230 141 C 232 135 235 133 240 133 C 245 133 248 135 250 141" fill="#F27A10" />

      {/* Podium #2 */}
      <rect x="42" y="144" width="76" height="84" rx="18" fill="url(#ob3-second)" />
      <text x="80" y="191" textAnchor="middle" fill="#FFFFFF" fontSize="24" fontWeight="800">
        #2
      </text>
      <text x="80" y="211" textAnchor="middle" fill="#DBEAFE" fontSize="10" fontWeight="700">
        1,060 pts
      </text>

      {/* Podium #3 */}
      <rect x="202" y="158" width="76" height="70" rx="18" fill="url(#ob3-third)" />
      <text x="240" y="199" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="800">
        #3
      </text>
      <text x="240" y="216" textAnchor="middle" fill="#FFEDD5" fontSize="10" fontWeight="700">
        940 pts
      </text>

      {/* Podium #1 */}
      <rect x="114" y="104" width="92" height="124" rx="22" fill="url(#ob3-first)" />
      <text x="160" y="168" textAnchor="middle" fill="#FFC83D" fontSize="34" fontWeight="800">
        #1
      </text>
      <rect x="131" y="182" width="58" height="22" rx="11" fill="#FFFFFF" opacity="0.14" />
      <text x="160" y="196.5" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
        1,180 pts
      </text>
    </svg>
  );
}
