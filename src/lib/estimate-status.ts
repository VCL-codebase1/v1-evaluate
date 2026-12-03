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
    if (assignee === "Representative" && userId) {
      return estimate.ownerUserId === userId;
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

export function filterEstimatesForRole(estimates: EstimateRecord[], role: string) {
  if (!hidesDraftEstimates(role)) return estimates;
  return estimates.filter((estimate) => estimate.reviewStage !== "draft");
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
