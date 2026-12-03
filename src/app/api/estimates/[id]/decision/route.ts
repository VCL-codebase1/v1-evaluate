import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { decideSheet, getEstimate } from "@/lib/db";
import { canDecideEstimate } from "@/lib/auth/roles";
import { notifyEstimateEvent } from "@/lib/notifications/notify";
import { log } from "@/lib/observability/logger";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const auth = await requireSession();
  if (!auth.session) return auth.response;
  if (!canDecideEstimate(auth.session.role)) {
    return NextResponse.json({ error: "You do not have access to this action." }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    decision?: "approved" | "returned" | "rejected";
    comment?: string;
  } | null;
  if (body?.decision !== "approved" && body?.decision !== "returned" && body?.decision !== "rejected") {
    return NextResponse.json({ error: "Choose approved, returned, or rejected." }, { status: 400 });
  }

  const result = await decideSheet(
    id,
    auth.session.organizationId,
    body.decision,
    auth.session.name,
    auth.session.role,
    typeof body.comment === "string" ? body.comment : "",
  );
  if ("error" in result) {
    const status = result.error === "Estimate not found."
      ? 404
      : "validation" in result
        ? 400
        : 409;
    return NextResponse.json({ error: result.error }, { status });
  }
  log.info("estimate.decision", { estimateId: id, decision: body.decision, by: auth.session.email, role: auth.session.role });
  const refreshed = await getEstimate(id, auth.session.organizationId);
  if (refreshed && result.notify) {
    void notifyEstimateEvent({
      organizationId: auth.session.organizationId,
      estimate: refreshed,
      kind: result.notify.kind,
      actorUserId: auth.session.userId,
      actorName: auth.session.name,
      comment: result.notify.comment,
      nextStep: result.notify.nextStep,
    });
  }
  return NextResponse.json(result.sheet);
}
