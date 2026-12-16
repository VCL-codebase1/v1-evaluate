import type { SheetCurrency, SourceMode } from "@/lib/types";

export const SHEET_TABS: { source: SourceMode; label: string }[] = [
  { source: "Local", label: "Local" },
  { source: "Air", label: "Air" },
  { source: "Sea", label: "Freight" },
];

export type SheetColId =
  | "sn"
  | "source"
  | "currency"
  | "item"
  | "brandModel"
  | "qty"
  | "requestedQty"
  | "base"
  | "other"
  | "bank1"
  | "delivery"
  | "markup"
  | "totalNgn"
  | "commission"
  | "installation"
  | "grand"
  | "surcharge"
  | "insurance"
  | "bank2"
  | "vat"
  | "wht"
  | "freight"
  | "customs"
  | "soncap"
  | "agency"
  | "shipping"
  | "warehouse"
  | "subFx"
  | "exRate"
  | "subNgn";

function withSourceColumn(columns: { id: SheetColId; label: string }[]) {
  const withoutSource = columns.filter((column) => column.id !== "source");
  const snIndex = withoutSource.findIndex((column) => column.id === "sn");
  if (snIndex === -1) return [{ id: "source" as const, label: "Source" }, ...withoutSource];
  return [
    ...withoutSource.slice(0, snIndex + 1),
    { id: "source" as const, label: "Source" },
    ...withoutSource.slice(snIndex + 1),
  ];
}

/** Place Qty and optional Requested qty immediately after Sub-total (NGN/Total), else after Sub-total (FX). */
function withQtyAfterSubtotal(columns: { id: SheetColId; label: string }[]) {
  const withoutQty = columns.filter((column) => column.id !== "qty" && column.id !== "requestedQty");
  const anchor = (["subNgn", "totalNgn", "subFx"] as const)
    .map((id) => withoutQty.findIndex((column) => column.id === id))
    .find((index) => index !== -1);
  const insertAt = anchor == null ? withoutQty.length : anchor + 1;
  return [
    ...withoutQty.slice(0, insertAt),
    { id: "qty" as const, label: "Qty" },
    { id: "requestedQty" as const, label: "Requested qty" },
    ...withoutQty.slice(insertAt),
  ];
}

export const SHEET_COLUMNS: Record<SourceMode, { id: SheetColId; label: string }[]> = {
  Local: withQtyAfterSubtotal(withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "brandModel", label: "Brand / model" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "bank1", label: "Bank 1" },
    { id: "vat", label: "VAT %" },
    { id: "wht", label: "Withholding tax %" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup %" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Ex-rate" },
    { id: "totalNgn", label: "Total (NGN)" },
    { id: "commission", label: "Sales rep commission %" },
    { id: "installation", label: "Installation %" },
    { id: "grand", label: "Grand total (NGN)" },
  ])),
  Air: withQtyAfterSubtotal(withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "brandModel", label: "Brand / model" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "surcharge", label: "Energy surcharge %" },
    { id: "bank1", label: "Bank 1" },
    { id: "bank2", label: "Bank 2 %" },
    { id: "vat", label: "VAT %" },
    { id: "wht", label: "Withholding tax %" },
    { id: "freight", label: "Freight cost" },
    { id: "customs", label: "Custom duty %" },
    { id: "soncap", label: "SONCAP" },
    { id: "agency", label: "Agency %" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup %" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Ex-rate" },
    { id: "subNgn", label: "Sub-total (NGN)" },
    { id: "installation", label: "Installation %" },
    { id: "commission", label: "Sales rep commission %" },
    { id: "grand", label: "Grand total (NGN)" },
  ])),
  Sea: withQtyAfterSubtotal(withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "brandModel", label: "Brand / model" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "surcharge", label: "Energy surcharge %" },
    { id: "insurance", label: "Insurance %" },
    { id: "bank1", label: "Bank 1" },
    { id: "bank2", label: "Bank 2 %" },
    { id: "vat", label: "VAT %" },
    { id: "wht", label: "Withholding tax %" },
    { id: "freight", label: "Freight cost" },
    { id: "customs", label: "Duty" },
    { id: "soncap", label: "SONCAP" },
    { id: "shipping", label: "Shipping line %" },
    { id: "warehouse", label: "Terminal + warehousing" },
    { id: "agency", label: "Agency %" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup %" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Exchange rate" },
    { id: "subNgn", label: "Sub-total (NGN)" },
    { id: "installation", label: "Installation" },
    { id: "commission", label: "Sales rep commission %" },
    { id: "grand", label: "Grand total (NGN)" },
  ])),
};

export const UNIFIED_COLUMNS: { id: SheetColId; label: string; activeFor: SourceMode[] }[] = [
  { id: "sn", label: "S/N", activeFor: ["Local", "Air", "Sea"] },
  { id: "source", label: "Source", activeFor: ["Local", "Air", "Sea"] },
  { id: "currency", label: "Currency", activeFor: ["Local", "Air", "Sea"] },
  { id: "item", label: "Item description", activeFor: ["Local", "Air", "Sea"] },
  { id: "brandModel", label: "Brand / model", activeFor: ["Local", "Air", "Sea"] },
  { id: "base", label: "Base price", activeFor: ["Local", "Air", "Sea"] },
  { id: "other", label: "Other charges", activeFor: ["Local", "Air", "Sea"] },
  { id: "surcharge", label: "Energy surcharge %", activeFor: ["Air", "Sea"] },
  { id: "insurance", label: "Insurance %", activeFor: ["Sea"] },
  { id: "bank1", label: "Bank 1", activeFor: ["Local", "Air", "Sea"] },
  { id: "bank2", label: "Bank 2 %", activeFor: ["Air", "Sea"] },
  { id: "vat", label: "VAT %", activeFor: ["Local", "Air", "Sea"] },
  { id: "wht", label: "Withholding tax %", activeFor: ["Local", "Air", "Sea"] },
  { id: "freight", label: "Freight cost", activeFor: ["Air", "Sea"] },
  { id: "customs", label: "Custom duty", activeFor: ["Air", "Sea"] },
  { id: "soncap", label: "SONCAP", activeFor: ["Air", "Sea"] },
  { id: "shipping", label: "Shipping line %", activeFor: ["Sea"] },
  { id: "warehouse", label: "Terminal + warehousing", activeFor: ["Sea"] },
  { id: "agency", label: "Agency %", activeFor: ["Air", "Sea"] },
  { id: "delivery", label: "Delivery", activeFor: ["Local", "Air", "Sea"] },
  { id: "markup", label: "Markup %", activeFor: ["Local", "Air", "Sea"] },
  { id: "subFx", label: "Sub-total (FX)", activeFor: ["Local", "Air", "Sea"] },
  { id: "exRate", label: "Ex-rate", activeFor: ["Local", "Air", "Sea"] },
  { id: "totalNgn", label: "Total (NGN)", activeFor: ["Local"] },
  { id: "subNgn", label: "Sub-total (NGN)", activeFor: ["Air", "Sea"] },
  { id: "qty", label: "Qty", activeFor: ["Local", "Air", "Sea"] },
  { id: "requestedQty", label: "Requested qty", activeFor: ["Local", "Air", "Sea"] },
  { id: "installation", label: "Installation", activeFor: ["Local", "Air", "Sea"] },
  { id: "commission", label: "Sales rep commission %", activeFor: ["Local", "Air", "Sea"] },
  { id: "grand", label: "Grand total (NGN)", activeFor: ["Local", "Air", "Sea"] },
];

export function columnActive(id: SheetColId, source: SourceMode) {
  const column = UNIFIED_COLUMNS.find((entry) => entry.id === id);
  return column ? column.activeFor.includes(source) : true;
}

/** Full sheet always; preferred currency only changes labels/display amounts. */
export function visibleSheetColumns(_preferredCurrency?: string | null) {
  return UNIFIED_COLUMNS;
}

export function sheetColumnLabel(label: string, preferredCurrency?: SheetCurrency | "" | null, source?: SourceMode) {
  let next = label;
  if (source === "Sea" && label === "Custom duty") next = "Duty";
  if (source === "Sea" && label === "Installation") next = "Installation";
  if (source !== "Sea" && label === "Installation") next = "Installation %";
  if (source === "Air" && label === "Custom duty") next = "Custom duty %";

  const currency = preferredCurrency && preferredCurrency !== "NGN" ? preferredCurrency : "NGN";
  if (currency === "NGN") return next;
  return next
    .replaceAll("(NGN)", `(${currency})`)
    .replaceAll("NGN", currency);
}

export const SHEET_NOTES: Record<SourceMode, string> = {
  Local: "Local sourcing. Bank 1, other charges, and delivery are amounts. Markup, VAT, and withholding tax are percentages.",
  Air: "Airport / courier. Bank 1, freight, SONCAP, and delivery are amounts. Surcharge, Bank 2, duty, agency, markup, VAT, and withholding tax are percentages.",
  Sea: "Sea freight. Duty, terminal + warehousing, delivery, installation, freight, Bank 1, and SONCAP are amounts. Other rule-driven charges show as percentages.",
};

export const ALL_SHEET_CURRENCIES = ["NGN", "USD", "EUR", "GBP", "JPY", "OTHER"] as const;
