import { env } from "../config/env.js";

/**
 * Dispatch a 4-digit Forgot Password reset code to the user's email inbox.
 * Uses EmailJS REST API when EMAILJS_* env vars are configured, otherwise logs
 * cleanly in backend console and returns local test-mode metadata.
 */
export async function sendResetCodeEmail(toEmail, code) {
  if (env.EMAILJS_SERVICE_ID && env.EMAILJS_TEMPLATE_ID && env.EMAILJS_PUBLIC_KEY) {
    const payload = {
      service_id: env.EMAILJS_SERVICE_ID,
      template_id: env.EMAILJS_TEMPLATE_ID,
      user_id: env.EMAILJS_PUBLIC_KEY,
      template_params: {
        to_email: toEmail,
        user_email: toEmail,
        email: toEmail,
        reset_code: code,
        otp_code: code,
        code,
        app_name: "Quizo",
        expires_in: "5 minutes",
      },
    };
    if (env.EMAILJS_PRIVATE_KEY) {
      payload.accessToken = env.EMAILJS_PRIVATE_KEY;
    }

    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return { delivered: true, provider: "emailjs" };
    }
  }

  console.log(`[Quizo Mailer] 4-digit reset code for ${toEmail}: ${code} (expires in 5m)`);
  return { delivered: false, provider: "backend-dev" };
}
