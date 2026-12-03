const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDayIndex(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / MS_PER_DAY);
}

/**
 * Compute live 7-day streak maintenance status from persisted user stats.
 * Rule: Take part in a quiz at least once every 7 days to keep your streak alive.
 */
export function computeLiveStreak(stats = {}, now = new Date()) {
  const rawStreak = Number(stats?.currentStreakDays || 0);
  const longestStreakDays = Number(stats?.longestStreakDays || rawStreak || 0);
  const lastQuizActivityAt = stats?.lastQuizActivityAt || null;

  if (!lastQuizActivityAt || rawStreak <= 0) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      lastQuizActivityAt: null,
      daysUntilExpiry: 0,
      streakStatus: "inactive",
    };
  }

  const todayIdx = toUtcDayIndex(now);
  const lastIdx = toUtcDayIndex(lastQuizActivityAt);
  if (todayIdx === null || lastIdx === null) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      lastQuizActivityAt: null,
      daysUntilExpiry: 0,
      streakStatus: "inactive",
    };
  }

  const daysSinceLast = Math.max(0, todayIdx - lastIdx);
  if (daysSinceLast > 7) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      lastQuizActivityAt,
      daysUntilExpiry: 0,
      streakStatus: "expired",
    };
  }

  const daysUntilExpiry = Math.max(0, 7 - daysSinceLast);
  return {
    currentStreakDays: rawStreak,
    longestStreakDays: Math.max(longestStreakDays, rawStreak),
    lastQuizActivityAt,
    daysUntilExpiry,
    streakStatus: daysUntilExpiry <= 2 ? "expiring_soon" : "active",
  };
}

/**
 * Record quiz participation for a user and update their 7-day maintained streak.
 * - First activity ever -> 1 day
 * - Same calendar day -> stays at current streak (at least 1)
 * - 1..7 days after last activity -> increments streak by 1 day
 * - >7 days after last activity -> resets cleanly to 1 day
 */
export function recordQuizStreakActivity(stats = {}, now = new Date()) {
  const prevStreak = Number(stats?.currentStreakDays || 0);
  const prevLongest = Number(stats?.longestStreakDays || 0);
  const lastQuizActivityAt = stats?.lastQuizActivityAt || null;
  const todayIdx = toUtcDayIndex(now);
  const lastIdx = lastQuizActivityAt ? toUtcDayIndex(lastQuizActivityAt) : null;

  let nextStreak = 1;
  if (lastIdx !== null && todayIdx !== null && prevStreak > 0) {
    const diff = todayIdx - lastIdx;
    if (diff <= 0) {
      nextStreak = prevStreak;
    } else if (diff <= 7) {
      nextStreak = prevStreak + 1;
    } else {
      nextStreak = 1;
    }
  }

  const nextLongest = Math.max(prevLongest, nextStreak);
  const updatedStats = {
    ...stats,
    currentStreakDays: nextStreak,
    longestStreakDays: nextLongest,
    lastQuizActivityAt: now.toISOString(),
  };

  return {
    ...updatedStats,
    ...computeLiveStreak(updatedStats, now),
  };
}
