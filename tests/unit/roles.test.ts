import {
  canActOnWorkflowStep,
  canDecideEstimate,
  canManageExchangeRates,
  canManageUsers,
  canSubmitEstimate,
  returnTargetLabel,
  returnWorkflowStep,
} from "../../src/lib/auth/roles";
import {
  canResubmitReturnedEstimate,
  estimateNeedsYou,
  estimateStatusLabel,
} from "../../src/lib/estimate-status";
import type { EstimateRecord } from "../../src/lib/types";

describe("organization roles", () => {
  it("lets a representative submit and blocks them from deciding", () => {
    expect(canSubmitEstimate("Representative")).toBe(true);
    expect(canDecideEstimate("Representative")).toBe(false);
  });

  it("lets a line manager decide the first review step only", () => {
    expect(canDecideEstimate("Line Manager")).toBe(true);
    expect(canActOnWorkflowStep("Line Manager", "created")).toBe(false);
    expect(canActOnWorkflowStep("Line Manager", "line_manager")).toBe(true);
    expect(canActOnWorkflowStep("Line Manager", "sales_director")).toBe(false);
  });

  it("lets a sales director decide only the director step", () => {
    expect(canActOnWorkflowStep("Sales Director", "sales_director")).toBe(true);
    expect(canActOnWorkflowStep("Sales Director", "line_manager")).toBe(false);
    expect(canActOnWorkflowStep("Sales Director", "final")).toBe(false);
  });

  it("limits user management to the organization Super Admin", () => {
    expect(canManageUsers("Super Admin")).toBe(true);
    expect(canManageUsers("Admin")).toBe(false);
    expect(canManageUsers("Sales Director")).toBe(false);
  });

  it("lets representatives and line managers edit exchange rates", () => {
    expect(canManageExchangeRates("Representative")).toBe(true);
    expect(canManageExchangeRates("Line Manager")).toBe(true);
    expect(canManageExchangeRates("Sales Director")).toBe(true);
  });

  it("returns estimates one step back in the hierarchy", () => {
    expect(returnWorkflowStep("line_manager")).toBe("created");
    expect(returnTargetLabel("line_manager")).toBe("Representative");
    expect(returnWorkflowStep("sales_director")).toBe("line_manager");
    expect(returnTargetLabel("sales_director")).toBe("Line Manager");
  });
});

describe("estimate status after return", () => {
  const base = {
    id: "EST-1",
    title: "Pump",
    clientName: "Acme",
    originator: "Alex",
    ownerUserId: "rep-1",
    organizationId: "org-1",
    status: "rejected",
    totalNgn: 100,
    qref: "",
    version: "v1",
  } as unknown as EstimateRecord;

  it("shows Returned and Needs you only for the assignee", () => {
    const returnedToRep = { ...base, reviewStage: "returned" as const, workflowStep: "created" };
    expect(estimateStatusLabel(returnedToRep.reviewStage)).toBe("Returned");
    expect(estimateNeedsYou(returnedToRep, "Line Manager")).toBe(false);
    expect(estimateNeedsYou(returnedToRep, "Representative")).toBe(true);
    expect(canResubmitReturnedEstimate("Representative", "created")).toBe(true);
    expect(canResubmitReturnedEstimate("Line Manager", "created")).toBe(false);

    const returnedToLm = { ...base, reviewStage: "returned" as const, workflowStep: "line_manager" };
    expect(estimateNeedsYou(returnedToLm, "Sales Director")).toBe(false);
    expect(estimateNeedsYou(returnedToLm, "Line Manager")).toBe(true);
    expect(canResubmitReturnedEstimate("Line Manager", "line_manager")).toBe(true);
  });

  it("locks rejected estimates with no Needs you", () => {
    const rejected = { ...base, reviewStage: "rejected" as const, workflowStep: "final" };
    expect(estimateStatusLabel(rejected.reviewStage)).toBe("Rejected");
    expect(estimateNeedsYou(rejected, "Line Manager")).toBe(false);
    expect(estimateNeedsYou(rejected, "Representative")).toBe(false);
  });
});
