import nodemailer from "nodemailer";
import { formatAuditTrailHtml, formatAuditTrailPlain } from "@/lib/audit-display";
import type { AuditEvent } from "@/lib/types";
import { log } from "@/lib/observability/logger";

type MailPayload = {
  to: string[];
  subject: string;
  headline: string;
  body: string;
  estimateId: string;
  events: AuditEvent[];
  actionUrl?: string;
};

function appBaseUrl() {
  return (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

function gmailUser() {
  return (process.env.GMAIL_USER || process.env.SMTP_USER || "").trim();
}

function gmailPass() {
  // Prefer an App Password for Google accounts with 2FA.
  return (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASS || process.env.SMTP_PASS || "").trim();
}

function fromAddress() {
  const configured = (process.env.NOTIFY_FROM_EMAIL || "").trim();
  if (configured) return configured;
  const user = gmailUser();
  return user ? `V11 Estimate <${user}>` : "";
}

export function emailConfigured() {
  return Boolean(gmailUser() && gmailPass() && fromAddress());
}

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: (process.env.SMTP_SECURE || "true").toLowerCase() !== "false",
    auth: {
      user: gmailUser(),
      pass: gmailPass(),
    },
  });
}

export async function sendEstimateNotificationEmail(payload: MailPayload) {
  if (!emailConfigured() || payload.to.length === 0) return { sent: false as const, reason: "not_configured" as const };

  const link = payload.actionUrl
    || (appBaseUrl() ? `${appBaseUrl()}/approval?estimate=${encodeURIComponent(payload.estimateId)}` : "");
  const trailHtml = formatAuditTrailHtml(payload.events);
  const trailText = formatAuditTrailPlain(payload.events);
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;">
      <h1 style="font-size:20px;margin:0 0 12px;">${escapeHtml(payload.headline)}</h1>
      <p style="margin:0 0 16px;line-height:1.5;">${escapeHtml(payload.body)}</p>
      ${link ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 14px;background:#2f4bff;color:#fff;text-decoration:none;border-radius:6px;">Open estimate</a></p>` : ""}
      <h2 style="font-size:16px;margin:0 0 10px;">Full audit trail</h2>
      ${trailHtml}
    </div>
  `;
  const text = `${payload.headline}\n\n${payload.body}\n\n${link ? `Open estimate: ${link}\n\n` : ""}Full audit trail\n${trailText}\n`;

  try {
    const transporter = createTransport();
    await transporter.sendMail({
      from: fromAddress(),
      to: payload.to.join(", "),
      subject: payload.subject,
      html,
      text,
    });
    return { sent: true as const };
  } catch (error) {
    log.warn("notify.email.error", { message: error instanceof Error ? error.message : String(error) });
    return { sent: false as const, reason: "provider_error" as const };
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
