import { sendNotification, setVapidDetails } from "web-push";
import { randomUUID } from "crypto";
import { ensureDb } from "@/lib/db/schema";
import { sql } from "@/lib/db/client";
import { log } from "@/lib/observability/logger";

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

function vapidPublic() {
  return process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
}

function vapidPrivate() {
  return process.env.VAPID_PRIVATE_KEY || "";
}

function vapidSubject() {
  return process.env.VAPID_SUBJECT || "mailto:notifications@v11-estimate.local";
}

export function pushConfigured() {
  return Boolean(vapidPublic() && vapidPrivate());
}

export function getVapidPublicKey() {
  return vapidPublic();
}

function configureWebPush() {
  if (!pushConfigured()) return false;
  setVapidDetails(vapidSubject(), vapidPublic(), vapidPrivate());
  return true;
}

export async function savePushSubscription(
  organizationId: string,
  userId: string,
  subscription: PushSubscriptionInput,
) {
  await ensureDb();
  await sql()`
    insert into push_subscriptions(id, organization_id, user_id, endpoint, p256dh, auth, updated_at)
    values (
      ${`push-${randomUUID().replace(/-/g, "").slice(0, 20)}`},
      ${organizationId},
      ${userId},
      ${subscription.endpoint},
      ${subscription.keys.p256dh},
      ${subscription.keys.auth},
      now()
    )
    on conflict (endpoint) do update set
      organization_id = excluded.organization_id,
      user_id = excluded.user_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      updated_at = now()
  `;
}

export async function deletePushSubscription(endpoint: string, userId?: string) {
  await ensureDb();
  if (userId) {
    await sql()`delete from push_subscriptions where endpoint = ${endpoint} and user_id = ${userId}`;
    return;
  }
  await sql()`delete from push_subscriptions where endpoint = ${endpoint}`;
}

export async function sendPushToUsers(
  organizationId: string,
  userIds: string[],
  payload: { title: string; body: string; url?: string; estimateId?: string },
) {
  if (!configureWebPush() || userIds.length === 0) return { sent: 0 };

  await ensureDb();
  const rows = await sql()`
    select id, endpoint, p256dh, auth, user_id
    from push_subscriptions
    where organization_id = ${organizationId}
      and user_id in ${sql()(userIds)}
  `;

  let sent = 0;
  await Promise.all(rows.map(async (row) => {
    try {
      await sendNotification(
        {
          endpoint: String(row.endpoint),
          keys: { p256dh: String(row.p256dh), auth: String(row.auth) },
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          url: payload.url || (payload.estimateId ? `/approval?estimate=${payload.estimateId}` : "/approval"),
          estimateId: payload.estimateId || "",
          playSound: true,
        }),
      );
      sent += 1;
    } catch (error) {
      const statusCode = typeof error === "object" && error && "statusCode" in error
        ? Number((error as { statusCode?: number }).statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        await sql()`delete from push_subscriptions where id = ${String(row.id)}`;
      } else {
        log.warn("notify.push.failed", {
          userId: String(row.user_id),
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }));

  return { sent };
}
