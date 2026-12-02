"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { EstimationSheet } from "@/components/estimation/estimation-sheet";
import { RfqDetailsCard } from "@/components/rfq/rfq-details-card";
import { DEFAULT_RULES, type PricingRules } from "@/lib/commercial-types";
import { auditActionLabel, auditComment, auditStamp } from "@/lib/audit-display";
import { canManageExchangeRates, isOrgAdmin, returnTargetLabel } from "@/lib/auth/roles";
import {
  canEditEstimateSheet,
  canResubmitReturnedEstimate,
  estimateNeedsYou,
  estimateStatusLabel,
  estimateStatusTone,
} from "@/lib/estimate-status";
import { DEFAULT_RATES, formatGrandTotal, summarizeSheet } from "@/lib/estimation";
import { playNotificationSound } from "@/lib/notifications/sound";
import { toast } from "@/lib/toast";
import type { AuditEvent, EstimateRecord, ExchangeRateTable, ReviewStage, SheetLine } from "@/lib/types";

const STEPS = [
  "Estimate Created",
  "Approved by Line Manager",
  "Approved by Sales Director",
  "Finally Approved",
] as const;

type SheetPayload = {
  estimateId: string;
  reviewStage: ReviewStage;
  lines: SheetLine[];
  rates?: ExchangeRateTable;
  rules?: PricingRules;
  estimate?: EstimateRecord;
  summary: { grandTotalNgn: number };
};

function workflowPillClass(index: number, activeStep: number, selected: boolean) {
  if (!selected || activeStep < 0) return "workflow-pill";
  if (index < activeStep) return "workflow-pill is-done";
  if (index === activeStep) return "workflow-pill is-current";
  return "workflow-pill is-waiting";
}

/** Fill through the current step column so the bar lines up with the 4 equal pills. */
function progressWidth(activeStep: number) {
  if (activeStep < 0) return "0%";
  return `${((activeStep + 1) / STEPS.length) * 100}%`;
}

export function ApprovalPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("estimate");
  const [estimates, setEstimates] = useState<EstimateRecord[] | null>(null);
  const [sheet, setSheet] = useState<SheetPayload | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [role, setRole] = useState("");
  const [userId, setUserId] = useState("");
  const [comment, setComment] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [failed, setFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [sheetKey, setSheetKey] = useState(0);
  const [deciding, setDeciding] = useState<"approved" | "returned" | "submit" | "comment" | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { user?: { role?: string; userId?: string } } | null) => {
        setRole(payload?.user?.role ?? "");
        setUserId(payload?.user?.userId ?? "");
      })
      .catch(() => {
        setRole("");
        setUserId("");
      });
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/estimates")
      .then((response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json();
      })
      .then((data: { estimates: EstimateRecord[] }) => {
        if (active) setEstimates(data.estimates);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    fetch(`/api/estimates/${encodeURIComponent(selectedId)}/sheet`)
      .then((response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json();
      })
      .then((data: SheetPayload) => {
        if (active) setSheet(data);
      })
      .catch(() => {
        if (active) setSheet(null);
      });
    return () => {
      active = false;
    };
  }, [selectedId, loadAttempt]);

  useEffect(() => {
    let active = true;
    fetch("/api/audit")
      .then((response) => (response.ok ? response.json() : { events: [] }))
      .then((data: { events: AuditEvent[] }) => {
        if (active) setEvents(data.events ?? []);
      })
      .catch(() => {
        if (active) setEvents([]);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const selected = selectedId
    ? estimates?.find((estimate) => estimate.id === selectedId) ?? (sheet?.estimateId === selectedId ? sheet.estimate : null) ?? null
    : null;
  const activeSheet = selectedId && sheet?.estimateId === selectedId ? sheet : null;
  const stage = selected?.reviewStage ?? activeSheet?.reviewStage ?? null;
  const priced = useMemo(
    () => summarizeSheet(
      activeSheet?.lines ?? [],
      { ...DEFAULT_RATES, ...activeSheet?.rates },
      activeSheet?.rules ?? DEFAULT_RULES,
    ),
    [activeSheet],
  );
  const history = selectedId ? events.filter((event) => event.estimateId === selectedId) : [];
  const step = selected?.workflowStep ?? "created";
  const activeStep = !selectedId
    ? -1
    : stage === "approved" || step === "final"
      ? 3
      : stage === "returned"
        ? (step === "line_manager" ? 1 : 0)
        : step === "sales_director"
          ? 2
          : step === "line_manager"
            ? 1
            : 0;
  const canDecide = stage === "in_review" && (
    (role === "Line Manager" && (step === "created" || step === "line_manager"))
    || (role === "Sales Director" && step === "sales_director")
    || role === "Admin"
    || role === "Super Admin"
  );
  const atDirectorStep = step === "sales_director";
  const canSendToDirector = canDecide && !atDirectorStep && role !== "Sales Director";
  const canFinalApprove = canDecide && atDirectorStep && role !== "Line Manager";
  const isOwner = Boolean(selected && userId && selected.ownerUserId === userId);
  const canSubmit = (
    (stage === "draft" && (role === "Representative" || role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role)))
    || (stage === "returned" && canResubmitReturnedEstimate(role, step))
  );
  const canEditSheet = Boolean(selectedId) && stage != null && canEditEstimateSheet(role, stage, isOwner);
  const showRepProgress = Boolean(selected && stage === "in_review" && role === "Representative");
  const returnTarget = returnTargetLabel(step);
  const sheetMode = (
    stage === "in_review"
    && (role === "Line Manager" || role === "Sales Director" || isOrgAdmin(role))
  ) || !canSubmit
    ? "reviewer" as const
    : "originator" as const;

  function reloadQueue() {
    setEstimates(null);
    setLoadAttempt((current) => current + 1);
    setSheetKey((current) => current + 1);
  }

  async function decide(decision: "approved" | "returned") {
    if (!selectedId || deciding) return;
    setDecisionError("");
    setDeciding(decision);
    try {
      const response = await fetch(`/api/estimates/${encodeURIComponent(selectedId)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, comment }),
      });
      const payload = await response.json();
      if (!response.ok) {
        const message = payload.error || "Unable to record this decision.";
        setDecisionError(message);
        toast.error(message);
        return;
      }
      playNotificationSound();
      toast.success(
        decision === "approved"
          ? (canFinalApprove ? "Estimate approved" : "Estimate sent to the next reviewer")
          : `Returned to ${returnTarget} for correction`,
        { persist: true },
      );
      setComment("");
      router.refresh();
      reloadQueue();
    } catch {
      toast.error("Unable to record this decision. Check your connection and try again.");
    } finally {
      setDeciding(null);
    }
  }

  async function submitForReview() {
    if (!selectedId || deciding) return;
    setDecisionError("");
    setDeciding("submit");
    try {
      const response = await fetch(`/api/estimates/${encodeURIComponent(selectedId)}/submit`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        const message = payload?.error ?? "Unable to submit this estimate.";
        setDecisionError(message);
        toast.error(message);
        return;
      }
      playNotificationSound();
      toast.success("Estimate submitted for review", { persist: true });
      router.refresh();
      reloadQueue();
    } catch {
      toast.error("Unable to submit this estimate. Check your connection and try again.");
    } finally {
      setDeciding(null);
    }
  }

  async function postComment() {
    if (!selectedId || deciding || !comment.trim()) {
      if (!comment.trim()) setDecisionError("Enter a comment before posting.");
      return;
    }
    setDecisionError("");
    setDeciding("comment");
    try {
      const response = await fetch(`/api/estimates/${encodeURIComponent(selectedId)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        const message = payload?.error ?? "Unable to post this comment.";
        setDecisionError(message);
        toast.error(message);
        return;
      }
      playNotificationSound();
      toast.success("Comment posted", { persist: true });
      setComment("");
      reloadQueue();
    } catch {
      toast.error("Unable to post this comment. Check your connection and try again.");
    } finally {
      setDeciding(null);
    }
  }

  return (
    <div className="page-stack approvals-page">
      <h1 className="text-page-title">
        {selected ? `Approval · ${selected.id}` : "Approvals"}
        {selected ? (
          <span className={`queue-status is-${estimateStatusTone(selected.reviewStage)}`}>
            {estimateStatusLabel(selected.reviewStage, selected.workflowStep, role)}
          </span>
        ) : null}
      </h1>

      <section className="surface-card approvals-card">
        <h2>Quotation queue</h2>
        <div className="table-scroll">
          <table className="data-table approvals-queue">
            <thead>
              <tr>
                <th scope="col">Estimate</th>
                <th scope="col">Client</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Total (NGN)</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {failed ? (
                <tr>
                  <td className="table-empty" colSpan={6}>
                    The queue could not be loaded.
                    {" "}<button type="button" className="text-link" onClick={() => {
                      setFailed(false);
                      setEstimates(null);
                      setLoadAttempt((current) => current + 1);
                    }}>Try again</button>
                  </td>
                </tr>
              ) : estimates === null ? (
                <tr>
                  <td className="table-empty" colSpan={6}>Loading quotations…</td>
                </tr>
              ) : estimates.length === 0 ? (
                <tr>
                  <td className="table-empty" colSpan={6}>No quotation yet</td>
                </tr>
              ) : (
                estimates.map((estimate) => (
                  <tr key={estimate.id} className={estimate.id === selectedId ? "is-selected" : undefined}>
                    <td className="cell-strong">{estimate.id}</td>
                    <td>
                      {estimate.clientName || "—"}
                      {estimate.clientName ? <span className="queue-by"> · by {estimate.originator || "—"}</span> : null}
                    </td>
                    <td>{estimate.title || "—"}</td>
                    <td>
                      <span className={`queue-status is-${estimateStatusTone(estimate.reviewStage)}`}>
                        {estimateStatusLabel(estimate.reviewStage, estimate.workflowStep, role)}
                      </span>
                      {estimateNeedsYou(estimate, role, userId) ? <span className="needs-you">Needs you</span> : null}
                    </td>
                    <td>{estimate.totalNgn == null ? "—" : formatGrandTotal(estimate.totalNgn)}</td>
                    <td>
                      <button
                        type="button"
                        className="queue-action"
                        onClick={() => router.push(`/approval?estimate=${encodeURIComponent(estimate.id)}`)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface-card approvals-card">
        <h2>Estimate workflow · all roles</h2>
        <div className="workflow-progress">
          <div className="workflow-track" aria-hidden>
            <span style={{ width: progressWidth(activeStep) }} />
          </div>
          <ol className="workflow-pills">
            {STEPS.map((label, index) => (
              <li key={label}>
                <span className={workflowPillClass(index, activeStep, Boolean(selectedId))}>
                  {label}
                </span>
              </li>
            ))}
          </ol>
        </div>
        {selected ? (
          <p className="manager-note">
            {stage === "approved"
              ? "All workflow steps are complete."
              : stage === "returned"
                ? `Returned to ${step === "line_manager" ? "Line Manager" : "Representative"} — edit the sheet, then send for review again.`
                : step === "sales_director"
                  ? "Waiting on Sales Director action. LM and SD can still edit the sheet."
                  : step === "line_manager"
                    ? "Waiting on Line Manager action. LM and SD can edit the sheet during review."
                    : "Estimate created — complete the sheet and send for review."}
          </p>
        ) : null}
      </section>

      {selected ? <RfqDetailsCard estimate={selected} /> : null}

      {selected && stage === "returned" ? (
        <p className="text-error" role="status">
          This estimate was returned to {step === "line_manager" ? "Line Manager" : "Representative"}. Correct the sheet, then send it for review again.
        </p>
      ) : null}

      {selectedId ? (
        <section className="surface-card approvals-card approval-sheet-card">
          <div className="breakdown-head">
            <div>
              <h2>Cost breakdown · full estimation sheet</h2>
              <p>Line managers and sales directors can edit every field here or on the estimation page.</p>
            </div>
            {canEditSheet ? (
              <Link href={`/estimation?estimate=${encodeURIComponent(selectedId)}`} className="add-item-btn">
                <span aria-hidden>•</span> Open estimation page
              </Link>
            ) : null}
          </div>

          <EstimationSheet
            key={`${selectedId}-${sheetKey}`}
            estimateId={selectedId}
            mode={sheetMode}
            canEditRates={canManageExchangeRates(role)}
            editable={canEditSheet}
            embedded
            onSaved={reloadQueue}
          />

          {priced.itemCount > 0 ? (
            <div className="breakdown-grand">
              <span>Queue total (NGN)</span>
              <strong>{formatGrandTotal(priced.grandTotalNgn)}</strong>
            </div>
          ) : null}
        </section>
      ) : (
        <section className="surface-card approvals-card">
          <h2>Cost breakdown · full estimation sheet</h2>
          <p className="manager-note">Open an estimate to see the full sheet.</p>
        </section>
      )}

      {selected ? (
        <section className="surface-card approvals-card decision-card">
          {showRepProgress ? (
            <>
              <h2>Review progress</h2>
              <ol className="progress-list">
                <li>
                  <span className="progress-index is-done">1</span>
                  <div>
                    <p className="progress-name is-submitted">Submitted</p>
                    <p className="progress-detail">Estimate sent for review</p>
                  </div>
                </li>
                <li>
                  <span className={`progress-index ${step === "sales_director" ? "is-done" : "is-current"}`}>2</span>
                  <div>
                    <p className="progress-name is-pending">Pending review</p>
                    <p className="progress-detail">
                      {step === "sales_director" ? "Awaiting Sales Director decision" : "Awaiting Line Manager decision"}
                    </p>
                  </div>
                </li>
                <li>
                  <span className="progress-index">3</span>
                  <div>
                    <p className="progress-name is-waiting">Decision</p>
                    <p className="progress-detail">Approval or changes requested</p>
                  </div>
                </li>
              </ol>
              <p className="progress-detail">The estimate will be locked once it is approved.</p>
              <div className="decision-stack">
                <Link href={`/estimation?estimate=${encodeURIComponent(selected.id)}`} className="queue-action decision-btn">
                  Back to estimation sheet
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2>Your decision</h2>
              <label className="field-label" htmlFor="decision-comment">Comment</label>
              <textarea id="decision-comment" className="field-input decision-comment" rows={4} value={comment} onChange={(event) => setComment(event.target.value)} />
              {decisionError ? <p className="text-error" role="alert">{decisionError}</p> : null}
              <div className="decision-stack">
                {canEditSheet ? (
                  <Link href={`/estimation?estimate=${encodeURIComponent(selected.id)}`} className="add-item-btn decision-btn">
                    Edit estimation sheet
                  </Link>
                ) : null}
                {canSubmit ? (
                  <button type="button" className="add-item-btn decision-btn" disabled={deciding !== null} onClick={() => void submitForReview()}>
                    {deciding === "submit" ? "Sending…" : "Send for review"}
                  </button>
                ) : null}
                {canFinalApprove ? (
                  <button type="button" className="add-item-btn decision-btn" disabled={deciding !== null} onClick={() => decide("approved")}>
                    {deciding === "approved" ? "Approving…" : "Final Approval"}
                  </button>
                ) : null}
                {canSendToDirector ? (
                  <button type="button" className="add-item-btn decision-btn" disabled={deciding !== null} onClick={() => decide("approved")}>
                    {deciding === "approved" ? "Approving…" : "Approve (Send to Sales Director)"}
                  </button>
                ) : null}
                {canDecide ? (
                  <button type="button" className="queue-action decision-btn" disabled={deciding !== null} onClick={() => decide("returned")}>
                    {deciding === "returned" ? "Returning…" : `Return to ${returnTarget}`}
                  </button>
                ) : null}
                {canDecide ? (
                  <button type="button" className="queue-action decision-btn is-reject" disabled={deciding !== null} onClick={() => decide("returned")}>
                    Reject
                  </button>
                ) : null}
                <button type="button" className="queue-action decision-btn" disabled={deciding !== null || !comment.trim()} onClick={() => void postComment()}>
                  {deciding === "comment" ? "Posting…" : "Post comment only"}
                </button>
                <button type="button" className="queue-action decision-btn" onClick={() => router.push("/approval")}>Close RFQ</button>
                {stage === "approved" ? (
                  <Link href="/reports" className="add-item-btn decision-btn">Create & Send Quotation to Client</Link>
                ) : null}
              </div>
            </>
          )}
        </section>
      ) : null}

      <section className="surface-card approvals-card">
        <h2 className="history-title">History</h2>
        {history.length === 0 ? (
          <p className="history-empty">No history yet</p>
        ) : (
          <ul className="history-list">
            {history.map((event) => {
              const note = auditComment(event);
              return (
                <li key={event.id} className={note ? "has-comment" : undefined}>
                  <div>
                    <span>{auditStamp(event.at)}</span>
                    <span aria-hidden> · </span>
                    <strong>{event.actor}</strong>
                    <span aria-hidden> · </span>
                    <strong>{event.estimateId}</strong>
                    <span aria-hidden> · </span>
                    <span>{auditActionLabel(event)}</span>
                  </div>
                  {note ? <p className="history-comment">{note}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
