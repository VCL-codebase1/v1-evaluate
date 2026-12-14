import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { listClients } from "@/lib/db";
import { ownedEstimateScope } from "@/lib/estimate-status";

export async function GET() {
  const auth = await requireSession();
  if (!auth.session) return auth.response;
  return NextResponse.json({
    clients: await listClients(
      auth.session.organizationId,
      ownedEstimateScope(auth.session.role, auth.session.userId),
    ),
  });
}
