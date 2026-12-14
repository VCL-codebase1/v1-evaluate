import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { filterEstimatesForRole } from "@/lib/estimate-status";
import { computeDashboardSummary, listEstimates } from "@/lib/estimates";
import { getSession } from "@/lib/session";
import { WORKFLOW_STEPS } from "@/lib/constants";
import type { DashboardSummary, EstimateRecord } from "@/lib/types";

export const metadata: Metadata = {
  title: "Dashboard",
};

const EMPTY_SUMMARY: DashboardSummary = {
  steps: WORKFLOW_STEPS,
  progress: 3,
  stats: [
    { key: "total", label: "Total estimates", value: 0, tone: "purple" },
    { key: "pending", label: "Pending review", value: 0, tone: "orange" },
    { key: "approved", label: "Approved", value: 0, tone: "green" },
    { key: "rejected", label: "Returned / Rejected", value: 0, tone: "red" },
  ],
};

const EMPTY_ESTIMATES: EstimateRecord[] = [];

async function DashboardSession() {
  const session = await getSession();
  if (!session) {
    return <DashboardView role="Representative" summary={EMPTY_SUMMARY} estimates={EMPTY_ESTIMATES} />;
  }
  const estimates = filterEstimatesForRole(await listEstimates(session.organizationId), session.role, session.userId);
  return (
    <DashboardView
      role={session.role}
      userId={session.userId}
      summary={computeDashboardSummary(estimates)}
      estimates={estimates}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <DashboardView role="Representative" summary={EMPTY_SUMMARY} estimates={EMPTY_ESTIMATES} />
      }
    >
      <DashboardSession />
    </Suspense>
  );
}
