import type { EstimateRecord, ReviewStage } from "@/lib/types";
import { isOrgAdmin, roleForWorkflowStep, type WorkflowStep } from "@/lib/auth/roles";

function asWorkflowStep(step?: string): WorkflowStep {
  if (step === "line_manager" || step === "sales_director" || step === "final" || step === "created") {
    return step;
  }
  return "created";
}

export function estimateStatusLabel(stage: ReviewStage, step?: string, role?: string) {
  if (stage === "approved") return "Finally Approved";
  if (stage === "rejected") return "Rejected";
  if (stage === "returned") return "Returned";
  if (stage === "in_review" && step === "sales_director") {
    return role === "Sales Director" ? "Under your Final Review" : "Pending";
  }
  if (stage === "in_review") {
    return role === "Line Manager" ? "Under your Review" : "Pending";
  }
  return "Draft";
}

export function estimateStatusTone(stage: ReviewStage) {
  if (stage === "approved") return "approved";
  if (stage === "rejected" || stage === "returned") return "returned";
  if (stage === "in_review") return "review";
  return "draft";
}

export function estimateNeedsYou(estimate: EstimateRecord, role: string, userId?: string) {
  if (estimate.reviewStage === "rejected" || estimate.reviewStage === "approved") return false;
  if (estimate.reviewStage === "returned") {
    const assignee = roleForWorkflowStep(asWorkflowStep(estimate.workflowStep));
    if (isOrgAdmin(role)) return true;
    if (role !== assignee) return false;
    // Returned to the originating rep — only that owner should see Needs you.
    if (assignee === "Representative") {
      return Boolean(userId) && estimate.ownerUserId === userId;
    }
    return true;
  }
  if (estimate.reviewStage !== "in_review") return false;
  if (role === "Line Manager") {
    return estimate.workflowStep === "line_manager" || estimate.workflowStep === "created";
  }
  if (role === "Sales Director") return estimate.workflowStep === "sales_director";
  return role === "Admin" || role === "Super Admin";
}

/** Managers and admins only see estimates that have left draft. */
export function hidesDraftEstimates(role: string) {
  return role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role);
}

/**
 * Line managers, sales directors, and admins see every sheet in the approval chain.
 * A representative only sees sheets they created.
 */
export function canViewEstimate(role: string, ownerUserId: string | null | undefined, userId?: string) {
  if (role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role)) return true;
  return Boolean(userId) && ownerUserId === userId;
}

/** Pass the signed-in user id so representatives are limited to sheets they created. */
export function filterEstimatesForRole<T extends { reviewStage: ReviewStage; ownerUserId: string | null }>(
  estimates: T[],
  role: string,
  userId?: string,
) {
  return estimates.filter((estimate) => {
    if (!canViewEstimate(role, estimate.ownerUserId, userId)) return false;
    if (hidesDraftEstimates(role) && estimate.reviewStage === "draft") return false;
    return true;
  });
}

/** Representatives' list queries are scoped to their own sheets. Reviewers see the org. */
export function ownedEstimateScope(role: string, userId: string) {
  return role === "Representative" ? userId : undefined;
}

export function canEditEstimateSheet(role: string, reviewStage: ReviewStage, isOwner: boolean) {
  if (reviewStage === "approved" || reviewStage === "rejected") return false;
  if (reviewStage === "in_review") {
    return role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role);
  }
  // draft / returned — owner and reviewers can correct the sheet
  return isOwner || role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role);
}

/** Who may resubmit after a return, based on reverse hierarchy. */
export function canResubmitReturnedEstimate(role: string, workflowStep?: string) {
  if (isOrgAdmin(role)) return true;
  const assignee = roleForWorkflowStep(asWorkflowStep(workflowStep));
  return role === assignee;
}
