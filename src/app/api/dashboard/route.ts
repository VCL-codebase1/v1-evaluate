import { NextResponse } from "next/server";
import { filterEstimatesForRole } from "@/lib/estimate-status";
import { computeDashboardSummary, listEstimates } from "@/lib/estimates";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const estimates = filterEstimatesForRole(
    await listEstimates(session.organizationId),
    session.role,
    session.userId,
  );
  return NextResponse.json({
    user: session,
    ...computeDashboardSummary(estimates),
  });
}
