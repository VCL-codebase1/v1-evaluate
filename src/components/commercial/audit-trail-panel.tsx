"use client";

import { useEffect, useState } from "react";
import { auditActionLabel, auditComment, auditStamp } from "@/lib/audit-display";
import type { AuditEvent } from "@/lib/types";

export function AuditTrailPanel() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/audit")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load the audit trail.");
        setEvents(payload.events ?? []);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load the audit trail."));
  }, []);

  return (
    <div className="page-stack">
      <h1 className="text-page-title">Audit trail</h1>
      <section className="surface-card approvals-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">User</th>
                <th scope="col">Action</th>
                <th scope="col">Comment</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr><td className="table-empty" colSpan={4}>{error}</td></tr>
              ) : events === null ? (
                <tr><td className="table-empty" colSpan={4}>Loading audit…</td></tr>
              ) : events.length === 0 ? (
                <tr><td className="table-empty" colSpan={4}>No audit yet</td></tr>
              ) : (
                events.map((event) => {
                  const comment = auditComment(event);
                  return (
                    <tr key={event.id} className={comment ? "audit-row-comment" : undefined}>
                      <td>{auditStamp(event.at)}</td>
                      <td>{event.actor}</td>
                      <td>
                        <span className="audit-action">{auditActionLabel(event)}</span>
                        <span className="audit-estimate-id"> · {event.estimateId}</span>
                      </td>
                      <td>{comment ? <span className="history-comment">{comment}</span> : "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
