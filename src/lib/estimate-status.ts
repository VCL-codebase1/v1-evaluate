import type { EstimateRecord, ReviewStage } from "@/lib/types";
import { isOrgAdmin } from "@/lib/auth/roles";

export function estimateStatusLabel(stage: ReviewStage, step?: string, role?: string) {
  if (stage === "approved") return "Finally Approved";
  if (stage === "returned") return "LM";
  if (stage === "in_review" && step === "sales_director") {
    return role === "Sales Director" ? "Under your Final Review" : "Under Sales Director Review";
  }
  if (stage === "in_review") return "Under Line Manager Review";
  return "Draft";
}

export function estimateStatusTone(stage: ReviewStage) {
  if (stage === "approved") return "approved";
  if (stage === "returned") return "returned";
  if (stage === "in_review") return "review";
  return "draft";
}

export function estimateNeedsYou(estimate: EstimateRecord, role: string) {
  if (estimate.reviewStage === "returned") {
    return role === "Line Manager" || isOrgAdmin(role);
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
  if (reviewStage === "approved") return false;
  if (reviewStage === "in_review") {
    return role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role);
  }
  // draft / returned
  return isOwner || role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role);
}
