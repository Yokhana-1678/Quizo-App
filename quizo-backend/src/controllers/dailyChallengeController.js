import crypto from "node:crypto";
import { query } from "../db/pool.js";
import { resolveCurrentUser } from "../middleware/auth.js";
import { readJsonBody, sendJson, toSafeInt } from "../utils/http.js";
import { recordQuizStreakActivity } from "../utils/streak.js";

/**
 * Badge catalog for Daily Challenge & Quiz Battle milestones
 */
export const BADGE_CATALOG = [
  {
    id: "first_spark",
    name: "First Spark",
    description: "Completed your first Daily Challenge",
    icon: "sparkles",
    color: "orange",
  },
  {
    id: "sharp_mind",
    name: "Sharp Mind",
    description: "Scored 80%+ accuracy in a Daily Challenge",
    icon: "target",
    color: "blue",
  },
  {
    id: "perfect_ace",
    name: "Perfect Ace",
    description: "Achieved 100% accuracy in a Daily Challenge",
    icon: "crown",
    color: "gold",
  },
  {
    id: "streak_3",
    name: "3-Day Flame",
    description: "Maintained a 3-day quiz streak",
    icon: "flame",
    color: "coral",
  },
  {
    id: "streak_7",
    name: "7-Day Legend",
    description: "Maintained a 7-day quiz streak",
    icon: "trophy",
    color: "purple",
  },
  {
    id: "battle_victor",
    name: "Battle Champion",
    description: "Won a Real-Time Quiz Battle",
    icon: "swords",
    color: "emerald",
  },
];

/**
 * Curated rotating pool of Daily Challenge sets — deterministically selects one fresh
 * 5-question challenge per calendar date (YYYY-MM-DD) so every day offers a brand-new challenge.
 */
const DAILY_CHALLENGE_POOL = [
  {
    title: "Algorithms & Logic Sprint",
    theme: "Computer Science",
    bonusPoints: 150,
    questions: [
      {
        id: "dc_algo_1",
        prompt: "What is the time complexity of binary search on a sorted array of n elements?",
        timer: 25,
        options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"],
        correctIndex: 1,
        explanation: "Binary search halves the remaining search interval on every comparison, yielding O(log n).",
        whyWrong: "Linear or log-linear bounds do not exploit the sorted halving property, and O(1) cannot locate an arbitrary value without hashing.",
      },
      {
        id: "dc_algo_2",
        prompt: "Which data structure follows the Last-In, First-Out (LIFO) principle?",
        timer: 25,
        options: ["Queue", "Stack", "Linked List", "Min-Heap"],
        correctIndex: 1,
        explanation: "A Stack pushes and pops elements from the same top end (Last-In, First-Out).",
        whyWrong: "Queues are FIFO, linked lists are general pointer sequences, and heaps order by priority.",
      },
      {
        id: "dc_algo_3",
        prompt: "Which traversal of a Binary Search Tree visits nodes in ascending sorted order?",
        timer: 25,
        options: ["Pre-order", "In-order", "Post-order", "Level-order"],
        correctIndex: 1,
        explanation: "In-order traversal visits Left -> Root -> Right, producing sorted values in a BST.",
        whyWrong: "Pre-order, post-order, and level-order visit the root before or after sorting the left subtree.",
      },
      {
        id: "dc_algo_4",
        prompt: "What data structure is typically used to implement Breadth-First Search (BFS)?",
        timer: 25,
        options: ["Stack", "Queue", "Trie", "Disjoint Set"],
        correctIndex: 1,
        explanation: "BFS explores vertices level by level using a FIFO Queue.",
        whyWrong: "Stacks drive Depth-First Search (DFS), not level-by-level BFS.",
      },
      {
        id: "dc_algo_5",
        prompt: "Which sorting algorithm guarantees O(n log n) time even in the worst case?",
        timer: 25,
        options: ["Quick Sort", "Insertion Sort", "Merge Sort", "Bubble Sort"],
        correctIndex: 2,
        explanation: "Merge Sort always divides in half and merges linearly, guaranteeing O(n log n) worst-case time.",
        whyWrong: "Quick Sort can degrade to O(n^2) on poor pivots, and Insertion/Bubble Sort are O(n^2) worst case.",
      },
    ],
  },
  {
    title: "Web & Cloud Architecture Pulse",
    theme: "Modern Web",
    bonusPoints: 150,
    questions: [
      {
        id: "dc_web_1",
        prompt: "Which HTTP status code indicates a resource was successfully created?",
        timer: 25,
        options: ["200 OK", "201 Created", "204 No Content", "302 Found"],
        correctIndex: 1,
        explanation: "201 Created explicitly signals that a POST/PUT request created a new resource on the server.",
        whyWrong: "200 is general success, 204 returns no body, and 302 is a temporary redirect.",
      },
      {
        id: "dc_web_2",
        prompt: "What does CORS control in modern web browsers?",
        timer: 25,
        options: [
          "CSS layout rendering speed",
          "Which cross-origin requests a browser permits",
          "Database SQL indexing",
          "Image compression ratio",
        ],
        correctIndex: 1,
        explanation: "Cross-Origin Resource Sharing (CORS) headers tell browsers which external origins may read API responses.",
        whyWrong: "CORS is a browser security protocol for cross-origin HTTP requests, not CSS or image tooling.",
      },
      {
        id: "dc_web_3",
        prompt: "Why is connection pooling important for serverless & cloud Postgres apps?",
        timer: 25,
        options: [
          "It disables SQL constraints",
          "It reuses database connections to handle high concurrency efficiently",
          "It replaces HTTPS encryption",
          "It removes the need for primary keys",
        ],
        correctIndex: 1,
        explanation: "Pooling multiplexes many client requests over a bounded set of backend Postgres connections.",
        whyWrong: "Pooling manages connection overhead and concurrency; it never disables security or schema rules.",
      },
      {
        id: "dc_web_4",
        prompt: "Which HTTP method is designed to apply partial updates to a resource?",
        timer: 25,
        options: ["GET", "PATCH", "HEAD", "OPTIONS"],
        correctIndex: 1,
        explanation: "PATCH applies partial modifications to an existing resource without replacing the entire object.",
        whyWrong: "GET and HEAD are read-only, and OPTIONS queries supported communication options.",
      },
      {
        id: "dc_web_5",
        prompt: "What is the main advantage of parameterized SQL queries ($1, $2)?",
        timer: 25,
        options: [
          "Larger payload sizes",
          "Prevention of SQL injection attacks",
          "Skipping database authentication",
          "Disabling indexes",
        ],
        correctIndex: 1,
        explanation: "Parameterized queries separate SQL code from user-supplied data, preventing SQL injection.",
        whyWrong: "Parameters harden query security and allow plan reuse rather than bypassing auth or indexes.",
      },
    ],
  },
  {
    title: "Cybersecurity & Privacy Shield",
    theme: "Security",
    bonusPoints: 150,
    questions: [
      {
        id: "dc_sec_1",
        prompt: "Why should passwords be stored using salted hashes instead of plain text?",
        timer: 25,
        options: [
          "To make logins slower for users",
          "To protect credentials and defeat rainbow-table lookups if breached",
          "To allow admins to email passwords back",
          "To reduce database storage to 1 byte",
        ],
        correctIndex: 1,
        explanation: "Unique salts plus slow one-way hashing (like scrypt/Argon2) make stolen hashes extremely hard to crack.",
        whyWrong: "One-way salted hashes are designed so nobody—not even admins—can read the original password.",
      },
      {
        id: "dc_sec_2",
        prompt: "Which principle means granting users only the minimal access needed for their role?",
        timer: 25,
        options: [
          "Open Relay",
          "Principle of Least Privilege",
          "Security by Obscurity",
          "Zero Compression",
        ],
        correctIndex: 1,
        explanation: "Least Privilege limits blast radius by giving each identity only the exact permissions required.",
        whyWrong: "Other options either weaken security or are unrelated to access control.",
      },
      {
        id: "dc_sec_3",
        prompt: "What does HTTPS primarily protect during client-server communication?",
        timer: 25,
        options: [
          "Confidentiality and integrity of data in transit via TLS",
          "Battery life on mobile devices",
          "Local hard drive fragmentation",
          "Font rendering quality",
        ],
        correctIndex: 0,
        explanation: "HTTPS wraps HTTP in TLS encryption, preventing eavesdropping and tampering in transit.",
        whyWrong: "HTTPS secures network transport; it does not manage battery or fonts.",
      },
      {
        id: "dc_sec_4",
        prompt: "What is a phishing attack?",
        timer: 25,
        options: [
          "Upgrading a server's RAM",
          "Tricking users into revealing sensitive info via deceptive messages",
          "Compressing PNG images",
          "Writing automated unit tests",
        ],
        correctIndex: 1,
        explanation: "Phishing uses social engineering—fake emails, links, or prompts—to steal credentials or data.",
        whyWrong: "Phishing targets human trust rather than hardware or test tooling.",
      },
      {
        id: "dc_sec_5",
        prompt: "Which authentication method provides the strongest defense against credential theft?",
        timer: 25,
        options: [
          "Reusing one password everywhere",
          "Multi-Factor Authentication (MFA) / Passkeys",
          "Writing passwords on a sticky note",
          "Using '123456' with no lockouts",
        ],
        correctIndex: 1,
        explanation: "MFA and phishing-resistant passkeys require cryptographic or secondary proof beyond a password.",
        whyWrong: "Weak or reused passwords allow instant account takeover once leaked.",
      },
    ],
  },
  {
    title: "Database & SQL Mastery",
    theme: "Databases",
    bonusPoints: 150,
    questions: [
      {
        id: "dc_db_1",
        prompt: "What does a PRIMARY KEY constraint enforce in PostgreSQL?",
        timer: 25,
        options: [
          "Allows duplicate NULL values",
          "Uniquely identifies each row and disallows NULL",
          "Deletes old rows automatically",
          "Converts text to uppercase",
        ],
        correctIndex: 1,
        explanation: "A primary key guarantees uniqueness and NOT NULL for every row in a table.",
        whyWrong: "Primary keys enforce entity identity and never permit NULL or duplicate values.",
      },
      {
        id: "dc_db_2",
        prompt: "What is the main purpose of creating an INDEX on a frequently filtered column?",
        timer: 25,
        options: [
          "Speed up read/lookup queries on large tables",
          "Prevent users from inserting rows",
          "Remove foreign key checks",
          "Turn SQL into HTML",
        ],
        correctIndex: 0,
        explanation: "Indexes let Postgres jump directly to matching rows instead of scanning the entire table.",
        whyWrong: "Indexes accelerate lookups while preserving full table semantics and constraints.",
      },
      {
        id: "dc_db_3",
        prompt: "Which PostgreSQL data type stores structured JSON in a fast binary format?",
        timer: 25,
        options: ["TEXT", "JSONB", "BYTEA", "SERIAL"],
        correctIndex: 1,
        explanation: "JSONB stores decomposed binary JSON supporting GIN indexing and fast key lookups.",
        whyWrong: "TEXT stores raw strings, BYTEA stores arbitrary bytes, and SERIAL is an auto-increment integer.",
      },
      {
        id: "dc_db_4",
        prompt: "In ACID transactions, what does 'Atomicity' guarantee?",
        timer: 25,
        options: [
          "Queries run without any CPU usage",
          "All statements in a transaction succeed together or roll back completely",
          "Tables never need backups",
          "Every column is encrypted automatically",
        ],
        correctIndex: 1,
        explanation: "Atomicity is 'all-or-nothing': partial writes never commit if any step fails.",
        whyWrong: "Atomicity governs transaction completion integrity, not hardware or backups.",
      },
      {
        id: "dc_db_5",
        prompt: "Why should production apps select explicit columns instead of blind SELECT *?",
        timer: 25,
        options: [
          "To reduce network egress, memory usage, and prevent accidental secret leaks",
          "Because PostgreSQL does not support SELECT *",
          "To force sequential table scans",
          "To slow down response parsing",
        ],
        correctIndex: 0,
        explanation: "Explicit column lists avoid fetching unused heavy fields (like JSON blobs) or sensitive columns like password hashes.",
        whyWrong: "Postgres supports SELECT *, but selecting explicit columns is cleaner, faster, and safer.",
      },
    ],
  },
];

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function pickChallengeForDate(dateStr) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  return DAILY_CHALLENGE_POOL[hash % DAILY_CHALLENGE_POOL.length];
}

async function ensureTodaysChallenge(dateStr) {
  const { rows } = await query(
    "SELECT challenge_date, title, theme, bonus_points, questions FROM daily_challenges WHERE challenge_date = $1 LIMIT 1",
    [dateStr]
  );
  if (rows[0]) return rows[0];

  const picked = pickChallengeForDate(dateStr);
  const inserted = await query(
    `INSERT INTO daily_challenges (challenge_date, title, theme, bonus_points, questions)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     ON CONFLICT (challenge_date) DO UPDATE SET title = EXCLUDED.title
     RETURNING challenge_date, title, theme, bonus_points, questions`,
    [dateStr, picked.title, picked.theme, picked.bonusPoints, JSON.stringify(picked.questions)]
  );
  return inserted.rows[0];
}

export const dailyChallengeController = {
  async getToday(req, res) {
    const today = getTodayUtcDate();
    const challenge = await ensureTodaysChallenge(today);
    const { user } = await resolveCurrentUser(req);

    let completion = null;
    let totalCompleted = 0;
    let unlockedBadgeIds = [];

    if (user?.id) {
      const compRes = await query(
        `SELECT id, score, bonus_points, accuracy, correct_count, total_questions, badge_ids, completed_at
         FROM daily_challenge_completions
         WHERE user_id = $1 AND challenge_date = $2
         LIMIT 1`,
        [user.id, today]
      );
      if (compRes.rows[0]) {
        const c = compRes.rows[0];
        completion = {
          id: c.id,
          score: c.score,
          bonusPoints: c.bonus_points,
          accuracy: c.accuracy,
          correctCount: c.correct_count,
          totalQuestions: c.total_questions,
          badgeIds: c.badge_ids || [],
          completedAt: c.completed_at,
        };
      }

      const countRes = await query(
        "SELECT COUNT(*)::int AS total FROM daily_challenge_completions WHERE user_id = $1",
        [user.id]
      );
      totalCompleted = countRes.rows[0]?.total || 0;
      unlockedBadgeIds = Array.isArray(user.stats?.badges) ? user.stats.badges : [];
    }

    return sendJson(res, 200, {
      date: challenge.challenge_date,
      title: challenge.title,
      theme: challenge.theme,
      bonusPoints: challenge.bonus_points,
      questions: challenge.questions || [],
      completedToday: Boolean(completion),
      completion,
      totalCompleted,
      streak: {
        currentStreakDays: user?.stats?.currentStreakDays || 0,
        longestStreakDays: user?.stats?.longestStreakDays || 0,
        daysUntilExpiry: user?.stats?.daysUntilExpiry || 0,
      },
      bonusPointsBalance: user?.stats?.bonusPoints || 0,
      unlockedBadgeIds,
      badgeCatalog: BADGE_CATALOG,
    });
  },

  async submitToday(req, res) {
    const body = await readJsonBody(req);
    const today = getTodayUtcDate();
    const challenge = await ensureTodaysChallenge(today);
    const { user } = await resolveCurrentUser(req);

    const totalQuestions = toSafeInt(
      body.totalQuestions ?? challenge.questions?.length,
      challenge.questions?.length || 5,
      1,
      100
    );
    const correctCount = toSafeInt(body.correctCount, 0, 0, totalQuestions);
    const accuracy = toSafeInt(body.accuracy, 0, 0, 100);
    const score = toSafeInt(body.score, 0, 0, 1_000_000);
    const answers = Array.isArray(body.answers) ? body.answers : [];

    // Compute real bonus points (base + accuracy bonus + streak bonus)
    const { daysUntilExpiry: _d, streakStatus: _s, ...rawStats } = user?.stats || {};
    let nextStats = rawStats;
    if (user?.id) {
      nextStats = recordQuizStreakActivity(nextStats);
    }
    const streakDays = Number(nextStats.currentStreakDays || 1);
    const baseBonus = Number(challenge.bonus_points || 150);
    const accuracyBonus = accuracy >= 100 ? 75 : accuracy >= 80 ? 40 : 0;
    const streakBonus = streakDays * 25;
    const totalBonus = baseBonus + accuracyBonus + streakBonus;

    // Evaluate newly unlocked badges
    const existingBadges = new Set(Array.isArray(nextStats.badges) ? nextStats.badges : []);
    const newlyUnlocked = [];
    const unlock = (badgeId) => {
      if (!existingBadges.has(badgeId)) {
        existingBadges.add(badgeId);
        newlyUnlocked.push(badgeId);
      }
    };

    unlock("first_spark");
    if (accuracy >= 80) unlock("sharp_mind");
    if (accuracy >= 100) unlock("perfect_ace");
    if (streakDays >= 3) unlock("streak_3");
    if (streakDays >= 7) unlock("streak_7");

    const allBadgeIds = Array.from(existingBadges);
    const userId = user?.id || `guest_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

    if (user?.id) {
      const { rows: compRows } = await query(
        `INSERT INTO daily_challenge_completions
           (id, user_id, challenge_date, score, bonus_points, accuracy, correct_count, total_questions, badge_ids, answers)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
         ON CONFLICT (user_id, challenge_date)
         DO UPDATE SET
           score = GREATEST(daily_challenge_completions.score, EXCLUDED.score),
           accuracy = GREATEST(daily_challenge_completions.accuracy, EXCLUDED.accuracy),
           correct_count = GREATEST(daily_challenge_completions.correct_count, EXCLUDED.correct_count),
           badge_ids = (
             SELECT COALESCE(jsonb_agg(DISTINCT val), '[]'::jsonb)
             FROM jsonb_array_elements_text(
               COALESCE(daily_challenge_completions.badge_ids, '[]'::jsonb) || COALESCE(EXCLUDED.badge_ids, '[]'::jsonb)
             ) AS val
           ),
           answers = EXCLUDED.answers,
           completed_at = NOW()
         RETURNING (xmax = 0) AS inserted`,
        [
          `dc_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
          user.id,
          today,
          score,
          totalBonus,
          accuracy,
          correctCount,
          totalQuestions,
          JSON.stringify(newlyUnlocked),
          JSON.stringify(answers),
        ]
      );
      const alreadyCompleted = !compRows[0]?.inserted;

      const prevCount = Number(
        nextStats.accuracyCount ??
          (Number(nextStats.sessionsJoined || 0) + Number(nextStats.dailyChallengesCompleted || 0))
      );
      const prevSum = Number(nextStats.accuracySum ?? prevCount * Number(nextStats.avgAccuracy || 0));
      const nextCount = alreadyCompleted ? Math.max(1, prevCount) : prevCount + 1;
      const nextSum = alreadyCompleted ? prevSum : prevSum + accuracy;
      const nextAvgAccuracy = Math.round(nextSum / nextCount);

      const updatedStats = {
        ...nextStats,
        bonusPoints: Number(nextStats.bonusPoints || 0) + (alreadyCompleted ? 0 : totalBonus),
        dailyChallengesCompleted:
          Number(nextStats.dailyChallengesCompleted || 0) + (alreadyCompleted ? 0 : 1),
        badges: allBadgeIds,
        lastScore: score + (alreadyCompleted ? 0 : totalBonus),
        avgAccuracy: nextAvgAccuracy,
        accuracySum: nextSum,
        accuracyCount: nextCount,
      };

      await query("UPDATE users SET stats = $1::jsonb WHERE id = $2", [
        JSON.stringify(updatedStats),
        user.id,
      ]);

      if (!alreadyCompleted) {
        await query(
          `INSERT INTO notifications (id, type, title, body, time_label, unread, action_code, action_type)
           VALUES ($1, 'score', $2, $3, 'Just now', TRUE, NULL, 'daily')`,
          [
            `n_dc_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
            `Daily Challenge Complete! +${totalBonus} Bonus Pts`,
            `You scored ${accuracy}% on "${challenge.title}". Streak: ${streakDays} ${
              streakDays === 1 ? "day" : "days"
            }.`,
          ]
        );
      }

      return sendJson(res, 200, {
        date: today,
        title: challenge.title,
        score,
        bonusPoints: alreadyCompleted ? 0 : totalBonus,
        bonusBreakdown: {
          baseBonus,
          accuracyBonus,
          streakBonus,
        },
        alreadyCompleted,
        accuracy,
        correctCount,
        totalQuestions,
        streakDays,
        newlyUnlockedBadgeIds: newlyUnlocked,
        unlockedBadgeIds: allBadgeIds,
        badgeCatalog: BADGE_CATALOG,
      });
    }

    return sendJson(res, 200, {
      date: today,
      title: challenge.title,
      score,
      bonusPoints: totalBonus,
      bonusBreakdown: { baseBonus, accuracyBonus, streakBonus },
      alreadyCompleted: false,
      accuracy,
      correctCount,
      totalQuestions,
      streakDays,
      newlyUnlockedBadgeIds: newlyUnlocked,
      unlockedBadgeIds: allBadgeIds,
      badgeCatalog: BADGE_CATALOG,
      guestId: userId,
    });
  },
};
