import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { listAudit } from "@/lib/db";
import { ownedEstimateScope } from "@/lib/estimate-status";

export async function GET() {
  const auth = await requireSession();
  if (!auth.session) return auth.response;
  return NextResponse.json({
    events: await listAudit(
      auth.session.organizationId,
      undefined,
      ownedEstimateScope(auth.session.role, auth.session.userId),
    ),
  });
}
