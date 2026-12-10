import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  functions: {
    quizoapi: {
      name: "Quizo REST API",
      source: "src/neonFunction.js",
      env: {
        JWT_SECRET: { value: process.env.JWT_SECRET, required: true },
        CORS_ORIGIN: { value: process.env.CORS_ORIGIN, required: false },
        NEON_BRANCH: { value: process.env.NEON_BRANCH, required: false },
        BREVO_API_KEY: { value: process.env.BREVO_API_KEY, required: false },
        BREVO_SENDER_EMAIL: { value: process.env.BREVO_SENDER_EMAIL, required: false },
        BREVO_SENDER_NAME: { value: process.env.BREVO_SENDER_NAME, required: false },
        RESEND_API_KEY: { value: process.env.RESEND_API_KEY, required: false },
        RESEND_FROM_EMAIL: { value: process.env.RESEND_FROM_EMAIL, required: false },
        FIREBASE_PROJECT_ID: { value: process.env.FIREBASE_PROJECT_ID, required: false },
      },
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      return { ttl: "7d" };
    }
    return {};
  },
});
