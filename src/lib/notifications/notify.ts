import { listAudit } from "@/lib/db";
import { listUsers, type PublicUser } from "@/lib/auth/users";
import { isOrgAdmin } from "@/lib/auth/roles";
import { sendEstimateNotificationEmail } from "@/lib/notifications/email";
import { sendPushToUsers } from "@/lib/notifications/push";
import { log } from "@/lib/observability/logger";
import type { EstimateRecord } from "@/lib/types";

export type NotifyKind =
  | "submitted"
  | "advanced"
  | "approved"
  | "returned"
  | "comment"
  | "rejected";

function uniqueByEmail(users: PublicUser[]) {
  const seen = new Set<string>();
  return users.filter((user) => {
    const email = user.email.toLowerCase();
    if (!email || seen.has(email)) return false;
    seen.add(email);
    return true;
  });
}

function involvedRoles(kind: NotifyKind, nextStep?: string) {
  if (kind === "submitted") {
    return nextStep === "sales_director"
      ? ["Sales Director", "Admin", "Super Admin"]
      : ["Line Manager", "Admin", "Super Admin"];
  }
  if (kind === "advanced") return ["Sales Director", "Admin", "Super Admin"];
  if (kind === "approved") return ["Representative", "Line Manager", "Admin", "Super Admin"];
  if (kind === "rejected") {
    return ["Representative", "Line Manager", "Sales Director", "Admin", "Super Admin"];
  }
  if (kind === "returned") {
    return nextStep === "line_manager"
      ? ["Line Manager", "Admin", "Super Admin"]
      : ["Representative", "Admin", "Super Admin"];
  }
  // comment: everyone in the approval chain
  return ["Representative", "Line Manager", "Sales Director", "Admin", "Super Admin"];
}

function copyFor(kind: NotifyKind, estimate: EstimateRecord, actorName: string, comment?: string) {
  const id = estimate.id;
  const title = estimate.title || estimate.clientName || id;
  if (kind === "submitted") {
    return {
      subject: `[V11] ${id} submitted for review`,
      headline: "Estimate submitted for review",
      body: `${actorName} submitted ${id} (${title}) for review.`,
    };
  }
  if (kind === "advanced") {
    return {
      subject: `[V11] ${id} approved by Line Manager`,
      headline: "Approved by Line Manager",
      body: `${actorName} approved ${id} (${title}) and sent it to the Sales Director.`,
    };
  }
  if (kind === "approved") {
    return {
      subject: `[V11] ${id} finally approved`,
      headline: "Finally approved",
      body: `${actorName} gave final approval to ${id} (${title}).`,
    };
  }
  if (kind === "rejected") {
    return {
      subject: `[V11] ${id} rejected — total rework`,
      headline: "Estimate rejected (sheet locked)",
      body: `${actorName} rejected ${id} (${title}) for total rework${comment ? `: ${comment}` : "."}`,
    };
  }
  if (kind === "returned") {
    return {
      subject: `[V11] ${id} returned for correction`,
      headline: "Estimate returned for correction",
      body: `${actorName} returned ${id} (${title})${comment ? `: ${comment}` : "."}`,
    };
  }
  return {
    subject: `[V11] New comment on ${id}`,
    headline: "New comment on estimate",
    body: `${actorName} commented on ${id} (${title})${comment ? `: ${comment}` : "."}`,
  };
}

export async function notifyEstimateEvent(input: {
  organizationId: string;
  estimate: EstimateRecord;
  kind: NotifyKind;
  actorUserId?: string | null;
  actorName: string;
  comment?: string;
  nextStep?: string;
}) {
  try {
    const users = await listUsers(input.organizationId);
    const roles = new Set(involvedRoles(input.kind, input.nextStep));
    const recipients = uniqueByEmail(
      users.filter((user) => {
        if (!user.isActive) return false;
        if (input.actorUserId && user.id === input.actorUserId) return false;
        if (user.id === input.estimate.ownerUserId) return true;
        // Other sales reps must not learn about a sheet they did not create.
        if (user.role === "Representative") return false;
        if (isOrgAdmin(user.role) || roles.has(user.role)) return true;
        return false;
      }),
    );
    if (recipients.length === 0) return;

    const events = await listAudit(input.organizationId, input.estimate.id);
    const copy = copyFor(input.kind, input.estimate, input.actorName, input.comment);
    const emails = recipients.map((user) => user.email);
    const userIds = recipients.map((user) => user.id);

    await Promise.all([
      sendEstimateNotificationEmail({
        to: emails,
        subject: copy.subject,
        headline: copy.headline,
        body: copy.body,
        estimateId: input.estimate.id,
        events,
      }),
      sendPushToUsers(input.organizationId, userIds, {
        title: copy.headline,
        body: copy.body,
        estimateId: input.estimate.id,
      }),
    ]);
  } catch (error) {
    log.warn("notify.event.failed", {
      estimateId: input.estimate.id,
      kind: input.kind,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
