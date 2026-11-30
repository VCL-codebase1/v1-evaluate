import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { deletePushSubscription, savePushSubscription } from "@/lib/notifications/push";

export async function POST(request: Request) {
  const auth = await requireSession();
  if (!auth.session) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  } | null;

  const endpoint = body?.endpoint?.trim() ?? "";
  const p256dh = body?.keys?.p256dh?.trim() ?? "";
  const keyAuth = body?.keys?.auth?.trim() ?? "";
  if (!endpoint || !p256dh || !keyAuth) {
    return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
  }

  await savePushSubscription(auth.session.organizationId, auth.session.userId, {
    endpoint,
    keys: { p256dh, auth: keyAuth },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireSession();
  if (!auth.session) return auth.response;
  const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
  const endpoint = body?.endpoint?.trim() ?? "";
  if (!endpoint) return NextResponse.json({ error: "Missing endpoint." }, { status: 400 });
  await deletePushSubscription(endpoint, auth.session.userId);
  return NextResponse.json({ ok: true });
}
