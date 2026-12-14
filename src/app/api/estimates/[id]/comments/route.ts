import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { addEstimateComment, getEstimate } from "@/lib/db";
import { canDecideEstimate, canSubmitEstimate } from "@/lib/auth/roles";
import { canViewEstimate } from "@/lib/estimate-status";
import { notifyEstimateEvent } from "@/lib/notifications/notify";
import { log } from "@/lib/observability/logger";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const auth = await requireSession();
  if (!auth.session) return auth.response;
  if (!canSubmitEstimate(auth.session.role) && !canDecideEstimate(auth.session.role)) {
    return NextResponse.json({ error: "You do not have access to comment on estimates." }, { status: 403 });
  }

  const { id } = await context.params;
  const estimate = await getEstimate(id, auth.session.organizationId);
  if (!estimate || !canViewEstimate(auth.session.role, estimate.ownerUserId, auth.session.userId)) {
    return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as { comment?: string } | null;
  const result = await addEstimateComment(
    id,
    auth.session.organizationId,
    auth.session.name,
    auth.session.role,
    typeof body?.comment === "string" ? body.comment : "",
  );
  if ("error" in result) {
    const status = result.error === "Estimate not found." ? 404 : "validation" in result ? 400 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }

  log.info("estimate.comment", { estimateId: id, by: auth.session.email, role: auth.session.role });
  void notifyEstimateEvent({
    organizationId: auth.session.organizationId,
    estimate: result.estimate,
    kind: "comment",
    actorUserId: auth.session.userId,
    actorName: auth.session.name,
    comment: result.comment,
  });
  return NextResponse.json({ ok: true, comment: result.comment });
}
