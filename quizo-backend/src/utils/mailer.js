import { env } from "../config/env.js";

/**
 * Dispatch a real 4-digit Forgot Password reset code to the user's email inbox via Resend.
 * All credentials (RESEND_API_KEY, RESEND_FROM_EMAIL) stay strictly server-side.
 * Never mocks or fakes delivery when Resend is unconfigured or rejects a request.
 */
export async function sendResetCodeEmail(toEmail, code, recipientName = "") {
  if (!env.RESEND_API_KEY) {
    return {
      delivered: false,
      provider: "unconfigured",
      reason:
        "Resend is not configured on the backend. Add RESEND_API_KEY and RESEND_FROM_EMAIL to quizo-backend/.env and redeploy.",
    };
  }

  const fromEmail = env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";
  const textBody = [
    `${greeting}`,
    "",
    `Your Quizo 4-digit password reset code is: ${code}`,
    "",
    "This code expires in 5 minutes and can only be used once.",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px 24px; background: #FAF8F2; border-radius: 20px; color: #0B1B3F;">
      <div style="margin-bottom: 18px; font-size: 20px; font-weight: 800; color: #0B1B3F;">
        Quizo <span style="color: #FF7A00;">•</span> Password Reset
      </div>
      <p style="margin: 0 0 16px; color: #5C687C; font-size: 14px; line-height: 1.6;">
        ${greeting} Enter the 4-digit verification code below in the Quizo app to reset your password.
      </p>
      <div style="background: #FFFFFF; border: 1px solid #D2DEEE; border-radius: 16px; padding: 20px; text-align: center; letter-spacing: 12px; font-size: 34px; font-weight: 800; color: #0B2154;">
        ${code}
      </div>
      <p style="margin: 16px 0 0; color: #7A869A; font-size: 12px; line-height: 1.5;">
        This code expires in <strong>5 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: `${code} is your Quizo password reset code`,
        html: htmlBody,
        text: textBody,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { delivered: true, provider: "resend", messageId: data?.id || null };
    }

    const detail = data?.message || `Resend returned HTTP ${res.status}`;
    console.error(`[Quizo Mailer] Resend API failed (${res.status}):`, detail);
    return {
      delivered: false,
      provider: "resend",
      reason: `Resend could not send the email: ${detail}`,
    };
  } catch (err) {
    console.error("[Quizo Mailer] Resend network error:", err?.message);
    return {
      delivered: false,
      provider: "resend",
      reason: "Network error contacting Resend email service. Please try again.",
    };
  }
}
