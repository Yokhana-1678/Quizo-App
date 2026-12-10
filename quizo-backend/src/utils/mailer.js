import { env } from "../config/env.js";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildResetEmailContent(code, recipientName = "") {
  const cleanName = String(recipientName || "").trim();
  const greetingText = cleanName ? `Hi ${cleanName},` : "Hi,";
  const greetingHtml = cleanName ? `Hi ${escapeHtml(cleanName)},` : "Hi,";
  const safeCodeHtml = escapeHtml(code);

  const subject = `${code} is your Quizo password reset code`;

  const textBody = [
    greetingText,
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
        ${greetingHtml} Enter the 4-digit verification code below in the Quizo app to reset your password.
      </p>
      <div style="background: #FFFFFF; border: 1px solid #D2DEEE; border-radius: 16px; padding: 20px; text-align: center; letter-spacing: 12px; font-size: 34px; font-weight: 800; color: #0B2154;">
        ${safeCodeHtml}
      </div>
      <p style="margin: 16px 0 0; color: #7A869A; font-size: 12px; line-height: 1.5;">
        This code expires in <strong>5 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `;

  return { cleanName, subject, textBody, htmlBody };
}

async function sendViaBrevo({ toEmail, cleanName, subject, textBody, htmlBody }) {
  const senderEmail = String(env.BREVO_SENDER_EMAIL || "").trim();
  const senderName = String(env.BREVO_SENDER_NAME || "Quizo").trim() || "Quizo";

  if (!senderEmail) {
    return {
      delivered: false,
      provider: "brevo",
      reason:
        "Brevo sender email is missing. Set BREVO_SENDER_EMAIL in quizo-backend/.env and redeploy.",
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: toEmail, name: cleanName || toEmail }],
        subject,
        htmlContent: htmlBody,
        textContent: textBody,
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { delivered: true, provider: "brevo", messageId: data?.messageId || null };
    }

    const detail = data?.message || data?.code || `Brevo returned HTTP ${res.status}`;
    console.error(`[Quizo Mailer] Brevo API failed (${res.status}):`, detail);
    return {
      delivered: false,
      provider: "brevo",
      reason: `Brevo could not send the email: ${detail}`,
    };
  } catch (err) {
    console.error("[Quizo Mailer] Brevo network error:", err?.message);
    return {
      delivered: false,
      provider: "brevo",
      reason: "Network error contacting Brevo email service. Please try again.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function sendViaResend({ toEmail, subject, textBody, htmlBody }) {
  const fromEmail = env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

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
        subject,
        html: htmlBody,
        text: textBody,
      }),
      signal: controller.signal,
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
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Dispatch a real 4-digit Forgot Password reset code to any user's email inbox.
 * Prefers Brevo Transactional Email API (delivers to any recipient without a custom domain),
 * falling back to Resend when Brevo is not configured.
 * All credentials stay strictly server-side.
 */
export async function sendResetCodeEmail(toEmail, code, recipientName = "") {
  const content = buildResetEmailContent(code, recipientName);

  if (env.BREVO_API_KEY) {
    return sendViaBrevo({ toEmail, ...content });
  }

  if (env.RESEND_API_KEY) {
    return sendViaResend({ toEmail, ...content });
  }

  return {
    delivered: false,
    provider: "unconfigured",
    reason:
      "Email delivery is not configured on the backend. Add BREVO_API_KEY and BREVO_SENDER_EMAIL (or RESEND_API_KEY) to quizo-backend/.env and redeploy.",
  };
}
