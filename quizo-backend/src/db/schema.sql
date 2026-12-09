-- Quizo PostgreSQL Schema (Managed as Code for Neon Lakebase Postgres)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  roll_no TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'Learner',
  avatar_url TEXT NOT NULL DEFAULT '',
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS sessions (
  code TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('quiz', 'poll')),
  title TEXT NOT NULL,
  host_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  participant_count INTEGER NOT NULL DEFAULT 1,
  timer_seconds INTEGER NOT NULL DEFAULT 30,
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  leaderboard JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON sessions (created_at DESC);

CREATE TABLE IF NOT EXISTS quiz_results (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  accuracy INTEGER NOT NULL DEFAULT 0,
  max_streak INTEGER NOT NULL DEFAULT 0,
  rank INTEGER NOT NULL DEFAULT 1,
  total_participants INTEGER NOT NULL DEFAULT 1,
  leaderboard JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS session_history (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('quiz', 'poll')),
  role TEXT NOT NULL CHECK (role IN ('hosted', 'joined')),
  title TEXT NOT NULL,
  date_label TEXT NOT NULL DEFAULT 'Today',
  question_count INTEGER NOT NULL DEFAULT 0,
  participant_count INTEGER NOT NULL DEFAULT 0,
  score INTEGER,
  accuracy INTEGER,
  rank INTEGER,
  response_count INTEGER,
  avg_accuracy INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_history_created_at ON session_history (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_session_history_code ON session_history (code);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  time_label TEXT NOT NULL DEFAULT 'Just now',
  unread BOOLEAN NOT NULL DEFAULT TRUE,
  action_code TEXT,
  action_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS password_reset_otps (
  email TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INTEGER NOT NULL DEFAULT 0,
  reset_token TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE password_reset_otps ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE password_reset_otps ADD COLUMN IF NOT EXISTS reset_token TEXT;

CREATE TABLE IF NOT EXISTS daily_challenges (
  challenge_date TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  theme TEXT NOT NULL,
  bonus_points INTEGER NOT NULL DEFAULT 150,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_challenge_completions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  challenge_date TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  accuracy INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  badge_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, challenge_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_completions_user
  ON daily_challenge_completions (user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS saved_questions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'quiz',
  session_code TEXT NOT NULL DEFAULT '',
  session_title TEXT NOT NULL DEFAULT '',
  question_id TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_index INTEGER NOT NULL DEFAULT 0,
  explanation TEXT NOT NULL DEFAULT '',
  why_wrong TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_questions_user
  ON saved_questions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS quiz_battles (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  host_id TEXT NOT NULL,
  host_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'live', 'finished')),
  timer_seconds INTEGER NOT NULL DEFAULT 25,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  players JSONB NOT NULL DEFAULT '[]'::jsonb,
  winner_name TEXT NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_battles_created_at
  ON quiz_battles (created_at DESC);
