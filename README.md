# Quizo — Learn. Play. Excel.

 Quizo – Interactive Quiz & Poll Platform

Quizo is an interactive quiz and polling application designed to make learning, knowledge sharing, and assessments more engaging. It provides users with a platform to create quizzes, participate in quizzes, explore topics, and track their performance.

- **Live Web App (Netlify):** https://quizo-app-live.netlify.app
- **Login / Sign Up:** https://quizo-app-live.netlify.app/auth/?tab=login
- **Direct Android APK Download (v1.1):** https://github.com/Yokhana-1678/Quizo-App/raw/main/Quizo.apk
- **Live Backend API Health (Neon Functions):** https://br-purple-snow-bigxx7g7-quizoapi.compute.c-5.ap-southeast-1.aws.neon.tech/api/health
- **Repository:** https://github.com/Yokhana-1678/Quizo-App

---
## App Features

- User Authentication – Secure user login and registration.
- Create Quiz – Generate quizzes using uploaded PDFs, documents, text, images, or specific topics.
- Create Polls – Create interactive polls and collect responses.
- Explore Quizzes – Discover and participate in available quizzes.
- Live Polls – Participate in real-time polling sessions.
- Leaderboard & Rankings – Compare scores and track performance.
- Streak Maintenance – Encourage consistent daily learning.
- Daily Quiz Reminders – Get reminders to maintain a daily learning habit.
- User Profile – Manage personal information and track activities.
- Quiz History – Review previous quiz attempts and results.

## Features

- **Authentication & Sessions**
  - Email/password sign up & login backed by Neon Postgres with salted `scrypt` password hashing and HS256 JWT tokens.
  - **Google Sign-In** via **Firebase Authentication** (`signInWithPopup` + automatic `signInWithRedirect` fallback) with server-side RS256 ID token verification.
  - Duplicate-proof user profiles stored in **Cloud Firestore** (`users/{uid}` via atomic transactions) and synced with Neon Postgres.
  - Persistent authentication sessions across browser reloads and app reopens.
- **Secure Forgot Password (4-Digit Email OTP)**
  - Real 4-digit OTP emails sent server-side via **Resend** (all API keys remain strictly server-side).
  - Cryptographically generated OTPs stored as email-scoped HMAC-SHA256 hashes, 5-minute expiry, 30-second resend cooldown, 5-attempt brute-force lock, and one-time verified `resetToken`.
- **Interactive Quizzes & Live Polls**
  - Create custom quizzes & live polls (manual or generated from topics/PDFs) and share via 6-digit join codes or QR codes.
  - Real-time lobby, countdown timers, review explanations, saved bookmarks, session history, and leaderboards.
- **Daily Challenges, Streaks & Quiz Battles**
  - Daily quiz challenges with bonus points, 7-day streak tracking, native daily phone notifications (via `@capacitor/local-notifications` with Android `AlarmManager` & reboot restore), and live head-to-head Quiz Battles.
- **Web + Android Mobile App**
  - Responsive mobile-first UI exported statically for **Netlify** and packaged as a native **Android APK** via **Capacitor**.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 16 (App Router, static export), React 19, Tailwind CSS 4, Lucide Icons |
| **Mobile** | Capacitor 9 (`@capacitor/core`, `@capacitor/android`, `@capacitor/local-notifications`) |
| **Auth & Cloud** | Firebase Authentication, Cloud Firestore, Firebase Analytics |
| **Backend API** | Node.js (ESM), Neon Functions (`@neon/functions`, `@neon/config`) |
| **Database** | Neon Lakebase PostgreSQL (`pg`) |
| **Email OTP** | Resend REST API |
| **Hosting** | Netlify (Web SPA + `/api/*` proxy), Neon Functions (Serverless API) |

---

## Project Structure

```text
Quizo App/
├── quizo-frontend/          # Next.js 16 web app + Capacitor Android wrapper
│   ├── app/                 # App Router pages (auth, forgot-password, home, quiz, poll, battle, daily-challenge, profile, etc.)
│   ├── components/          # Shared UI components, FirebaseAuthProvider, Avatar, SideNavDrawer, ToastProvider
│   ├── lib/                 # API client, Firebase setup & Google/Firestore auth helpers, quiz/QR utilities
│   ├── public/              # PWA manifest, icons, service worker
│   └── netlify.toml         # Netlify build, /api/* proxy, and cache headers
├── quizo-backend/           # Node.js REST API + Neon Functions adapter
│   ├── src/
│   │   ├── config/          # Environment loader
│   │   ├── controllers/     # Auth, sessions, polls, battles, daily challenges, bookmarks, rankings, notifications
│   │   ├── db/              # Neon Postgres pool, schema.sql, migrate.js
│   │   ├── middleware/      # JWT auth resolver
│   │   ├── routes/          # Declarative REST route table
│   │   └── utils/           # Crypto (scrypt, JWT, OTP HMAC), Firebase RS256 verifier, Resend mailer, streak logic
│   ├── neon.ts              # Neon Functions deployment config
│   └── server.js            # Local HTTP server entry point
└── README.md
```

---

## Local Development

### 1. Backend (`quizo-backend`)

```bash
cd quizo-backend
npm install
```

Copy `.env.example` to `.env` and fill in your server-side credentials:

```env
PORT=5000
CORS_ORIGIN=http://localhost:3000
JWT_SECRET=your_strong_secret
DATABASE_URL=your_neon_pooled_postgres_url
DATABASE_URL_UNPOOLED=your_neon_direct_postgres_url
RESEND_API_KEY=re_your_resend_api_key
RESEND_FROM_EMAIL=onboarding@resend.dev
FIREBASE_PROJECT_ID=quizo-app-d280f
```

Run migrations and start the backend:

```bash
npm run db:migrate
npm run dev
```

### 2. Frontend (`quizo-frontend`)

```bash
cd quizo-frontend
npm install
```

Copy `.env.local.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` (e.g. `http://localhost:5000/api` for local backend or your deployed Neon Functions URL), then start the dev server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

---

## Deployment

### Backend (Neon Functions)

```bash
cd quizo-backend
npm run db:migrate
neon deploy --env .env
```

### Frontend (Netlify)

Configured via `quizo-frontend/netlify.toml` (`npm run build` → publishes `out/` and proxies `/api/*` to Neon Functions).

### Android APK (Capacitor)

```bash
cd quizo-frontend
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The generated APK will be available at `quizo-frontend/android/app/build/outputs/apk/debug/app-debug.apk`.
