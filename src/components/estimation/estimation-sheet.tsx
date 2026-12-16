"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { DELIVERY_ZONE_OPTIONS } from "@/lib/delivery-zones";
import {
  DEFAULT_RATES,
  formatAmount,
  formatGrandTotal,
  summarizeSheet,
} from "@/lib/estimation";
import {
  ALL_SHEET_CURRENCIES,
  SHEET_NOTES,
  SHEET_TABS,
  columnActive,
  sheetColumnLabel,
  visibleSheetColumns,
  type SheetColId,
} from "@/lib/sheet-columns";
import { applySource, blankSheetLine, isLocalSource } from "@/lib/sheet-line";
import { toast } from "@/lib/toast";
import type { QuoteLine } from "@/lib/quote-analysis";
import type { DeliveryZone, ExchangeRateTable, ReviewStage, SheetCurrency, SheetLine, SourceMode } from "@/lib/types";
import { DEFAULT_RULES, type PricingRules } from "@/lib/commercial-types";

const SOURCE_OPTIONS = SHEET_TABS;

const RATE_FIELDS = [
  { currency: "GBP" as const, label: "GBP / NGN" },
  { currency: "EUR" as const, label: "EUR / NGN" },
  { currency: "USD" as const, label: "USD / NGN" },
  { currency: "JPY" as const, label: "JPY / NGN" },
];

function Dash() {
  return <span className="manager-na">—</span>;
}

function convertNgnToCurrency(amountNgn: number, currency: SheetCurrency, rates: ExchangeRateTable) {
  if (currency === "NGN") return amountNgn;
  const rate = rates[currency];
  if (!(rate > 0)) return null;
  return Math.round((amountNgn / rate) * 100) / 100;
}

/** Convert a line-currency (FX) amount into preferred display currency via NGN. */
function convertFxToPreferred(
  amountFx: number,
  lineRateToNgn: number,
  preferred: SheetCurrency,
  rates: ExchangeRateTable,
) {
  return convertNgnToCurrency(amountFx * (lineRateToNgn || 0), preferred, rates);
}

export function EstimationSheet({
  estimateId,
  version = "v1",
  mode = "originator",
  canEditRates = false,
  editable = true,
  embedded = false,
  onSaved,
}: {
  estimateId: string;
  version?: string;
  mode?: "originator" | "reviewer";
  canEditRates?: boolean;
  editable?: boolean;
  /** Render inside approval (or similar) without the page chrome / auto-navigation. */
  embedded?: boolean;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const estimateIdRef = useRef(estimateId);
  const scroller = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<SheetLine[]>(() => [blankSheetLine("line-1")]);
  const [rates, setRates] = useState<ExchangeRateTable>(DEFAULT_RATES);
  const [rules, setRules] = useState<PricingRules>(DEFAULT_RULES);
  const [reviewStage, setReviewStage] = useState<ReviewStage>("draft");
  const [preferredCurrency, setPreferredCurrency] = useState<SheetCurrency | "">("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [hint, setHint] = useState(true);
  const [pending, setPending] = useState<"save" | "submit" | "rates" | null>(null);
  const [ratesDirty, setRatesDirty] = useState(false);

  const locked = !editable || reviewStage === "approved" || reviewStage === "rejected";
  const summary = useMemo(() => summarizeSheet(lines, rates, rules), [lines, rates, rules]);
  const rulesConfigured = Object.values(rules).some((value) => value > 0);
  const missingRates = [...new Set(
    lines
      .filter((line) => line.currency !== "NGN" && !(Number(line.exchangeRateOverride) > 0) && (line.currency === "OTHER" || !(rates[line.currency] > 0)))
      .map((line) => line.currency),
  )];
  const columns = useMemo(() => visibleSheetColumns(preferredCurrency || null), [preferredCurrency]);
  const displayCurrency: SheetCurrency = preferredCurrency && preferredCurrency !== "NGN" ? preferredCurrency : "NGN";
  const usePreferredDisplay = displayCurrency !== "NGN";
  const preferredTotal = usePreferredDisplay
    ? convertNgnToCurrency(summary.grandTotalNgn, displayCurrency, rates)
    : summary.grandTotalNgn;
  const dominantSource = lines[0]?.source ?? "Local";
  const canSubmitNow = mode === "originator" && (reviewStage === "draft" || reviewStage === "returned");
  const canSaveNow = editable && reviewStage !== "approved" && reviewStage !== "rejected";

  function moneyFromNgn(amountNgn: number) {
    if (!usePreferredDisplay) return formatGrandTotal(amountNgn);
    const converted = convertNgnToCurrency(amountNgn, displayCurrency, rates);
    return converted == null ? "Set exchange rate" : formatGrandTotal(converted);
  }

  function moneyFromFx(amountFx: number, line: QuoteLine) {
    if (!usePreferredDisplay) return formatAmount(amountFx);
    const converted = convertFxToPreferred(amountFx, line.rate, displayCurrency, rates);
    return converted == null ? "Set exchange rate" : formatAmount(converted);
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      estimateIdRef.current = estimateId;
      try {
        const response = await fetch(`/api/estimates/${encodeURIComponent(estimateId)}/sheet`, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          lines?: SheetLine[];
          rates?: ExchangeRateTable;
          rules?: PricingRules;
          reviewStage?: ReviewStage;
          preferredCurrency?: SheetCurrency | "";
        } | null;
        if (!response.ok || !payload) throw new Error(payload?.error || "Unable to load the estimation sheet.");
        if (!active) return;
        const nextLines = payload.lines?.length
          ? payload.lines.map((line) => ({ ...blankSheetLine(line.id, line.source), ...line }))
          : [blankSheetLine("line-1")];
        setLines(nextLines);
        setRates({ ...DEFAULT_RATES, ...payload.rates });
        setRules(payload.rules ?? DEFAULT_RULES);
        setReviewStage(payload.reviewStage ?? "draft");
        setPreferredCurrency(payload.preferredCurrency || "");
      } catch (cause) {
        if (active) setLoadError(cause instanceof Error && cause.name === "TimeoutError"
          ? "The estimation sheet took too long to load. Try again."
          : cause instanceof Error ? cause.message : "Unable to load the estimation sheet.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [estimateId, loadAttempt]);

  function updateLine(id: string, patch: Partial<SheetLine>) {
    setLines((current) =>
      current.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, ...patch };
        if (patch.source) return applySource(next, patch.source);
        if (patch.sourcing === "Local") return applySource(next, "Local");
        if (patch.sourcing === "Foreign" && next.source === "Local") return applySource(next, "Air");
        return next;
      }),
    );
  }

  function afterPersist(nextStage?: ReviewStage) {
    if (nextStage) setReviewStage(nextStage);
    onSaved?.();
    if (embedded) {
      router.refresh();
      return;
    }
    router.push(`/approval?estimate=${encodeURIComponent(estimateIdRef.current)}`);
    router.refresh();
  }

  async function persistRates() {
    if (!canEditRates) return true;
    const response = await fetch("/api/exchange-rates", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rates }),
    });
    const payload = (await response.json().catch(() => null)) as { error?: string; rates?: ExchangeRateTable } | null;
    if (!response.ok) {
      toast.error(payload?.error ?? "Unable to save exchange rates.");
      return false;
    }
    if (payload?.rates) setRates({ ...DEFAULT_RATES, ...payload.rates });
    setRatesDirty(false);
    return true;
  }

  async function saveDraft() {
    if (missingRates.length > 0) {
      toast.error(`Set an NGN exchange rate for ${missingRates.join(", ")} above before saving.`);
      return;
    }
    setPending("save");
    try {
      if (ratesDirty && !(await persistRates())) return;
      const response = await fetch(`/api/estimates/${estimateIdRef.current}/sheet`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines, preferredCurrency }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string; reviewStage?: ReviewStage } | null;
      if (!response.ok) {
        toast.error(payload?.error ?? "Unable to save this draft.");
        return;
      }
      toast.success(mode === "reviewer" || reviewStage === "in_review" ? "Sheet saved" : "Draft saved", { persist: true });
      afterPersist(payload?.reviewStage);
    } catch {
      toast.error("Unable to save this draft. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  async function submit() {
    const named = lines.filter((line) => line.item.trim());
    if (named.length === 0) {
      toast.error("Add an item before submitting for review.");
      return;
    }
    setPending("submit");
    try {
      if (ratesDirty && !(await persistRates())) return;
      const saved = await fetch(`/api/estimates/${estimateIdRef.current}/sheet`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines, preferredCurrency }),
      });
      if (!saved.ok) {
        const payload = (await saved.json().catch(() => null)) as { error?: string } | null;
        toast.error(payload?.error ?? "Unable to save this sheet.");
        return;
      }
      const submitted = await fetch(`/api/estimates/${estimateIdRef.current}/submit`, { method: "POST" });
      const payload = (await submitted.json().catch(() => null)) as { error?: string; reviewStage?: ReviewStage } | null;
      if (!submitted.ok) {
        toast.error(payload?.error ?? "Unable to submit this estimate.");
        return;
      }
      if (payload?.reviewStage === "approved") {
        toast.success("Estimate finalized", { persist: true });
      } else {
        toast.success("Estimate submitted for review", { persist: true });
      }
      afterPersist(payload?.reviewStage);
    } catch {
      toast.error("Unable to submit this estimate. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  function numInput(
    line: QuoteLine,
    index: number,
    field: keyof SheetLine,
    label: string,
    inactive = false,
    placeholder = "",
  ) {
    return (
      <input
        className={inactive ? "sheet-input sheet-input-num is-inactive" : "sheet-input sheet-input-num"}
        value={inactive ? "" : ((line[field] as string | undefined) ?? "")}
        placeholder={inactive ? "" : placeholder}
        disabled={locked || inactive}
        aria-label={`${label} ${index + 1}`}
        onChange={(event) => updateLine(line.id, { [field]: event.target.value } as Partial<SheetLine>)}
      />
    );
  }

  function percentInput(
    line: QuoteLine,
    index: number,
    field: keyof SheetLine,
    label: string,
    ruleDefault: number,
    computedAmount: number,
    fromNgn = false,
    inactive = false,
  ) {
    if (inactive) return <span className="sheet-inactive">—</span>;
    return (
      <span className="sheet-inline-fields">
        {numInput(line, index, field, label, false, ruleDefault > 0 ? String(ruleDefault) : "")}
        <span className="sheet-computed-note">
          % · {fromNgn ? moneyFromNgn(computedAmount) : moneyFromFx(computedAmount, line)}
        </span>
      </span>
    );
  }

  function renderCell(col: SheetColId, line: QuoteLine, index: number) {
    const local = isLocalSource(line);
    const sea = line.source === "Sea";
    const courier = line.source === "Air" && line.freightType === "Courier";
    const inactive = !columnActive(col, line.source);
    switch (col) {
      case "sn":
        return <span className="sheet-index">{index + 1}</span>;
      case "source":
        return (
          <select
            className="sheet-select"
            value={line.source}
            disabled={locked}
            aria-label={`Source ${index + 1}`}
            onChange={(event) => updateLine(line.id, { source: event.target.value as SourceMode })}
          >
            {SOURCE_OPTIONS.map((option) => (
              <option key={option.source} value={option.source}>{option.label}</option>
            ))}
          </select>
        );
      case "currency":
        return (
          <select
            className={inactive ? "sheet-select is-inactive" : "sheet-select"}
            value={line.currency}
            disabled={locked || inactive}
            aria-label={`Currency ${index + 1}`}
            onChange={(event) => updateLine(line.id, { currency: event.target.value as SheetCurrency })}
          >
            {ALL_SHEET_CURRENCIES.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </select>
        );
      case "item":
        return (
          <input
            className="sheet-input sheet-input-item"
            value={line.item}
            disabled={locked}
            aria-label={`Item ${index + 1}`}
            onChange={(event) => updateLine(line.id, { item: event.target.value })}
          />
        );
      case "brandModel":
        return (
          <span className="sheet-inline-fields">
            <input
              className="sheet-input"
              value={line.manufacturer ?? ""}
              disabled={locked}
              placeholder="Brand"
              aria-label={`Brand ${index + 1}`}
              onChange={(event) => updateLine(line.id, { manufacturer: event.target.value })}
            />
            <input
              className="sheet-input"
              value={line.model ?? ""}
              disabled={locked}
              placeholder="Model"
              aria-label={`Model ${index + 1}`}
              onChange={(event) => updateLine(line.id, { model: event.target.value })}
            />
          </span>
        );
      case "qty":
        return numInput(line, index, "qty", "Qty", inactive);
      case "requestedQty":
        return numInput(line, index, "requestedQty", "Requested qty", inactive);
      case "base":
        return numInput(line, index, "base", "Base price", inactive);
      case "other":
        return numInput(line, index, "msc", "Other charges", inactive);
      case "bank1":
        if (inactive) return <span className="sheet-inactive">—</span>;
        return numInput(line, index, "bank1Amount", "Bank 1");
      case "delivery":
        if (inactive) return <span className="sheet-inactive">—</span>;
        return (
          <span className="sheet-inline-fields">
            <select
              className="sheet-select"
              value={line.deliveryZone ?? "within_city"}
              disabled={locked}
              aria-label={`Delivery zone ${index + 1}`}
              onChange={(event) => updateLine(line.id, { deliveryZone: event.target.value as DeliveryZone })}
            >
              {DELIVERY_ZONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {numInput(line, index, "delivery", "Delivery amount")}
          </span>
        );
      case "markup":
        return percentInput(
          line,
          index,
          "markup",
          "Markup %",
          local
            ? (line.localType === "Purchase" ? rules.localPurchaseMarkup : rules.localMarkup)
            : sea ? rules.seaMarkup : courier ? rules.courierMarkup : rules.markup,
          line.markupAmount,
          false,
          inactive,
        );
      case "totalNgn":
      case "subNgn":
        return inactive ? <span className="sheet-inactive">—</span> : moneyFromNgn(line.unitNgn);
      case "commission":
        if (inactive) return <span className="sheet-inactive">—</span>;
        return (
          <span className="sheet-inline-fields">
            <span className="sheet-computed-note">{rules.commission || 0}%</span>
            <span className="sheet-computed-note">{moneyFromNgn(line.commission)}</span>
          </span>
        );
      case "installation":
        if (inactive) return <span className="sheet-inactive">—</span>;
        if (sea) return numInput(line, index, "installation", "Installation amount");
        return percentInput(
          line,
          index,
          "installation",
          "Installation %",
          local ? rules.localInstallation : rules.installation,
          line.installationCharge,
          true,
        );
      case "grand":
        return moneyFromNgn(line.extendedNgn);
      case "surcharge":
        return percentInput(
          line,
          index,
          "surchargeRate",
          "Energy surcharge %",
          sea ? rules.seaSurcharge : rules.surcharge,
          line.surcharge,
          false,
          inactive,
        );
      case "insurance":
        return percentInput(line, index, "insuranceRate", "Insurance %", rules.insurance, line.insurance, false, inactive);
      case "bank2":
        return percentInput(
          line,
          index,
          "bank2Rate",
          "Bank 2 %",
          sea ? rules.seaBank : courier ? rules.courierBank : rules.airBank,
          line.bank2,
          false,
          inactive,
        );
      case "vat":
        return percentInput(line, index, "vatRate", "VAT %", rules.vat, line.vat, false, inactive);
      case "wht":
        return percentInput(line, index, "withholdingRate", "Withholding tax %", rules.withholding, Math.abs(line.withholding), false, inactive);
      case "freight":
        return numInput(line, index, "freight", "Freight cost", inactive);
      case "customs":
        if (inactive) return <span className="sheet-inactive">—</span>;
        if (sea) return numInput(line, index, "customsAmount", "Duty");
        return percentInput(
          line,
          index,
          "customsRate",
          "Custom duty %",
          courier ? rules.courierCustoms : rules.customs,
          line.customs,
        );
      case "soncap":
        if (inactive) return <span className="sheet-inactive">—</span>;
        return (
          <span className="sheet-inline-fields">
            <input
              type="checkbox"
              checked={line.applySoncap ?? false}
              disabled={locked}
              aria-label={`SONCAP applies ${index + 1}`}
              onChange={(event) => updateLine(line.id, { applySoncap: event.target.checked })}
            />
            {line.applySoncap ? numInput(line, index, "soncapAmount", "SONCAP amount") : <Dash />}
          </span>
        );
      case "agency":
        return percentInput(
          line,
          index,
          "agencyRate",
          "Agency %",
          courier ? rules.courierAgency : sea ? rules.seaAgency : rules.agency,
          line.agent,
          false,
          inactive,
        );
      case "shipping":
        return percentInput(line, index, "shippingRate", "Shipping line %", rules.shipping, line.shipping, false, inactive);
      case "warehouse":
        if (inactive) return <span className="sheet-inactive">—</span>;
        return numInput(line, index, "warehouse", "Terminal + warehousing");
      case "subFx":
        return inactive ? <span className="sheet-inactive">—</span> : moneyFromFx(line.systemCost, line);
      case "exRate":
        return (
          <input
            className={inactive ? "sheet-input sheet-input-num is-inactive" : "sheet-input sheet-input-num"}
            type="number"
            min="0"
            step="any"
            placeholder={inactive ? "" : String(rates[line.currency] || "")}
            value={inactive ? "" : (line.exchangeRateOverride ?? "")}
            disabled={locked || inactive || line.currency === "NGN"}
            aria-label={`Exchange rate ${index + 1}`}
            onChange={(event) => updateLine(line.id, { exchangeRateOverride: event.target.value })}
          />
        );
      default:
        return <Dash />;
    }
  }

  if (loading || loadError) {
    return (
      <div className={embedded ? "sheet-embedded" : "page-stack"}>
        {embedded ? null : <h1 className="text-page-title">Estimation sheet</h1>}
        {loading ? <p role="status">{embedded ? "Loading…" : "Loading estimation sheet…"}</p> : (
          <div>
            <p className="text-error" role="alert">{loadError}</p>
            <Button type="button" variant="primary" size="sm" onClick={() => setLoadAttempt((current) => current + 1)}>Try again</Button>
          </div>
        )}
      </div>
    );
  }

  const submitLabel = reviewStage === "approved"
    ? "Finally approved"
    : reviewStage === "rejected"
      ? "Rejected — locked"
      : reviewStage === "in_review"
        ? "Submitted for review"
        : pending === "submit"
          ? "Submitting…"
          : "Submit for review";

  return (
    <div className={embedded ? "sheet-embedded" : "page-stack"}>
      <div className="page-heading">
        {embedded ? null : <h1 className="text-page-title">Estimation sheet</h1>}
        <div className="sheet-heading-actions">
          {canSaveNow ? (
            <Button type="button" variant="quiet" size="sm" onClick={() => void saveDraft()} disabled={pending !== null || missingRates.length > 0}>
              {pending === "save" ? "Saving…" : mode === "reviewer" || reviewStage === "in_review" ? "Save sheet" : "Save draft"}
            </Button>
          ) : null}
          {mode === "originator" ? (
            <Button type="button" variant="primary" size="sm" onClick={submit} disabled={!canSubmitNow || pending !== null || missingRates.length > 0}>
              {submitLabel}
            </Button>
          ) : null}
        </div>
      </div>
      {reviewStage === "returned" ? (
        <p className="text-error" role="status">This estimate was returned for correction. Update the sheet and send it for review again.</p>
      ) : null}
      {reviewStage === "rejected" ? (
        <p className="text-error" role="status">This estimate was rejected for total rework. The sheet is locked and cannot be edited.</p>
      ) : null}

      <section className="surface-card panel-card sheet-rates-card">
        <div className="sheet-rates-head">
          <div>
            <h2 className="text-block-title">Exchange rates</h2>
            <p className="manager-note">Organization rates apply unless a line has its own exchange rate. Sales reps and line managers can update these rates here.</p>
          </div>
          {canEditRates && !locked ? (
            <Button
              type="button"
              variant="quiet"
              size="sm"
              disabled={pending !== null || !ratesDirty}
              onClick={async () => {
                setPending("rates");
                try {
                  const saved = await persistRates();
                  if (saved) toast.success("Exchange rates saved");
                } catch {
                  toast.error("Unable to save exchange rates. Check your connection and try again.");
                } finally {
                  setPending(null);
                }
              }}
            >
              {pending === "rates" ? "Saving rates…" : "Save rates"}
            </Button>
          ) : null}
        </div>
        <div className="rate-grid">
          {RATE_FIELDS.map((field) => (
            <TextField
              key={field.currency}
              label={field.label}
              name={`sheet-${field.currency}`}
              type="number"
              min="0.000001"
              step="any"
              value={rates[field.currency] > 0 ? rates[field.currency] : ""}
              readOnly={locked || !canEditRates}
              onChange={(event) => {
                setRatesDirty(true);
                setRates((current) => ({ ...current, [field.currency]: Number(event.target.value) }));
              }}
            />
          ))}
        </div>
        {!canEditRates ? (
          <p className="manager-note">Shared rates can be edited by sales reps, line managers, and directors. Enter a line rate where a quote uses a different rate.</p>
        ) : null}
      </section>

      <div className="sheet-toolbar">
        <label className="sheet-preferred-currency">
          <span>Client preferred currency</span>
          <select
            className="sheet-select"
            value={preferredCurrency}
            disabled={locked}
            aria-label="Client preferred currency"
            onChange={(event) => setPreferredCurrency(event.target.value as SheetCurrency | "")}
          >
            <option value="">Show all columns</option>
            {ALL_SHEET_CURRENCIES.filter((currency) => currency !== "OTHER").map((currency) => (
              <option key={currency} value={currency}>{currency}</option>
            ))}
          </select>
        </label>
        <div className="sheet-actions">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setLines((current) => [...current, blankSheetLine(crypto.randomUUID(), dominantSource)])}
            disabled={locked}
          >
            + Add item
          </Button>
        </div>
      </div>

      <p className="manager-note">{SHEET_NOTES[dominantSource]} Choose Local, Air, or Freight per row from the Source column.</p>
      {!loading && !rulesConfigured ? <p className="text-error" role="alert">This organization has not entered pricing rules yet. Ask an administrator to set them before submitting a quotation.</p> : null}
      {missingRates.length > 0 ? (
        <p className="text-error" role="alert">
          Set an NGN exchange rate for {missingRates.join(", ")} above or on each affected line before saving or submitting.
        </p>
      ) : null}
      {usePreferredDisplay ? (
        <p className="manager-note">
          Client preferred currency is {displayCurrency}. Sheet totals are shown in {displayCurrency} (NGN values are hidden).
        </p>
      ) : null}

      <section className="surface-card panel-card manager-sheet" aria-busy={loading}>
        <div className="manager-scroll-wrap">
          {hint ? (
            <div className="swipe-hint" aria-hidden>
              <span className="swipe-hint-hand">←</span>
              Swipe left
            </div>
          ) : null}
          <div
            className="manager-scroll"
            ref={scroller}
            onScroll={(event) => {
              if (event.currentTarget.scrollLeft > 12) setHint(false);
            }}
          >
            <table className="data-table manager-table sheet-table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.id} scope="col">
                      {sheetColumnLabel(column.label, preferredCurrency, dominantSource)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.lines.map((line, index) => (
                  <tr key={line.id}>
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={[
                          column.id === "sn" ? "sticky-col sheet-index" : "",
                          column.id === "item" ? "sticky-col sticky-second" : "",
                          column.id === "grand" ? "sheet-line-subtotal" : "",
                          columnActive(column.id, line.source) ? "" : "is-inactive",
                        ].filter(Boolean).join(" ") || undefined}
                      >
                        {renderCell(column.id, line, index)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="manager-sheet-actions">
          <p className="sheet-note">
            Items {summary.itemCount} · {estimateId} · {version}
          </p>
          <div className="sheet-grand-totals">
            <p className="breakdown-grand">
              <span>Grand total ({displayCurrency})</span>
              <strong>
                {preferredTotal == null ? "Set exchange rate" : formatGrandTotal(preferredTotal)}
              </strong>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
