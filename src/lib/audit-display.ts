import type { AuditEvent } from "@/lib/types";

export function auditActionLabel(event: AuditEvent) {
  if (event.action === "estimate.created") return "Estimate created";
  if (event.action === "sheet.saved") return "Sheet updated";
  if (event.action === "sheet.submitted") return "Submitted for review";
  if (event.action === "sheet.advanced") return "Approved by Line Manager; sent to Sales Director";
  if (event.action === "sheet.approved") return "Finally approved by Sales Director";
  if (event.action === "sheet.returned") {
    const detail = event.detail.toLowerCase();
    if (detail.includes("representative")) return "Returned to Representative for correction";
    if (detail.includes("line manager")) return "Returned to Line Manager for correction";
    return "Returned for correction";
  }
  if (event.action === "sheet.rejected") return "Rejected — total rework (sheet locked)";
  if (event.action === "sheet.comment") return "Comment added";
  return event.detail?.split(":")[0]?.trim() || event.action || "Updated";
}

/** Pull a free-text comment out of audit detail when present. */
export function auditComment(event: AuditEvent): string | null {
  if (event.action === "sheet.comment") {
    const text = event.detail.trim();
    return text || null;
  }
  const detail = event.detail.trim();
  if (!detail) return null;
  const separators = [": ", " — ", " - "];
  for (const separator of separators) {
    const index = detail.indexOf(separator);
    if (index === -1) continue;
    const prefix = detail.slice(0, index).toLowerCase();
    const looksLikeDecision =
      prefix.includes("approved")
      || prefix.includes("returned")
      || prefix.includes("submitted")
      || prefix.includes("comment");
    if (!looksLikeDecision) continue;
    const comment = detail.slice(index + separator.length).trim();
    if (comment) return comment;
  }
  return null;
}

export function auditStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatAuditTrailPlain(events: AuditEvent[]) {
  if (events.length === 0) return "No audit history yet.";
  return events
    .map((event) => {
      const comment = auditComment(event);
      const line = `${auditStamp(event.at)} · ${event.actor} · ${event.estimateId} · ${auditActionLabel(event)}`;
      return comment ? `${line}\n  Comment: ${comment}` : line;
    })
    .join("\n");
}

export function formatAuditTrailHtml(events: AuditEvent[]) {
  if (events.length === 0) return "<p>No audit history yet.</p>";
  const items = events
    .map((event) => {
      const comment = auditComment(event);
      const commentHtml = comment
        ? `<div style="margin-top:6px;padding:8px 10px;border-left:3px solid #0f766e;background:#ecfdf5;color:#0f766e;border-radius:4px;"><strong>Comment:</strong> ${escapeHtml(comment)}</div>`
        : "";
      return `<li style="margin:0 0 12px;padding-bottom:12px;border-bottom:1px solid #e5e7eb;">
        <div style="color:#6b7280;font-size:12px;">${escapeHtml(auditStamp(event.at))}</div>
        <div><strong>${escapeHtml(event.actor)}</strong> · ${escapeHtml(event.estimateId)}</div>
        <div>${escapeHtml(auditActionLabel(event))}</div>
        ${commentHtml}
      </li>`;
    })
    .join("");
  return `<ul style="list-style:none;padding:0;margin:0;">${items}</ul>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
