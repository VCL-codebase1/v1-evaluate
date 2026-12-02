import type { SourceMode } from "@/lib/types";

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
  | "qty"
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
  | "freight"
  | "customs"
  | "soncap"
  | "agency"
  | "shipping"
  | "warehouse"
  | "subFx"
  | "exRate"
  | "subNgn";

/**
 * Columns after Sub-total (FX) that are hidden when a non-NGN preferred currency is selected.
 * Grand total (NGN) stays visible so the sheet always shows the same grand total as default.
 */
export const COLUMNS_AFTER_FX: SheetColId[] = [
  "exRate",
  "totalNgn",
  "subNgn",
  "installation",
  "commission",
];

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

export const SHEET_COLUMNS: Record<SourceMode, { id: SheetColId; label: string }[]> = {
  Local: withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "bank1", label: "Bank 1" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Ex-rate" },
    { id: "totalNgn", label: "Total (NGN)" },
    { id: "commission", label: "Sales rep commission" },
    { id: "installation", label: "Installation" },
    { id: "qty", label: "Qty" },
    { id: "grand", label: "Grand total (NGN)" },
  ]),
  Air: withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "surcharge", label: "Energy surcharge" },
    { id: "bank1", label: "Bank 1" },
    { id: "bank2", label: "Bank 2" },
    { id: "freight", label: "Freight" },
    { id: "customs", label: "Custom duty" },
    { id: "soncap", label: "SONCAP" },
    { id: "agency", label: "Agency" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Ex-rate" },
    { id: "subNgn", label: "Sub-total (NGN)" },
    { id: "installation", label: "Installation" },
    { id: "commission", label: "Sales rep commission" },
    { id: "qty", label: "Qty" },
    { id: "grand", label: "Grand total (NGN)" },
  ]),
  Sea: withSourceColumn([
    { id: "sn", label: "S/N" },
    { id: "currency", label: "Currency" },
    { id: "item", label: "Item description" },
    { id: "qty", label: "Qty" },
    { id: "base", label: "Base price" },
    { id: "other", label: "Other charges" },
    { id: "surcharge", label: "Energy surcharge" },
    { id: "insurance", label: "Insurance" },
    { id: "bank1", label: "Bank 1" },
    { id: "bank2", label: "Bank 2" },
    { id: "freight", label: "Freight" },
    { id: "customs", label: "Custom duty" },
    { id: "soncap", label: "SONCAP" },
    { id: "shipping", label: "Shipping line" },
    { id: "warehouse", label: "Terminal + warehousing" },
    { id: "agency", label: "Agency" },
    { id: "delivery", label: "Delivery" },
    { id: "markup", label: "Markup" },
    { id: "subFx", label: "Sub-total (FX)" },
    { id: "exRate", label: "Exchange rate" },
    { id: "subNgn", label: "Sub-total (NGN)" },
    { id: "installation", label: "Installation" },
    { id: "commission", label: "Sales rep commission" },
    { id: "grand", label: "Grand total (NGN)" },
  ]),
};

export const UNIFIED_COLUMNS: { id: SheetColId; label: string; activeFor: SourceMode[] }[] = [
  { id: "sn", label: "S/N", activeFor: ["Local", "Air", "Sea"] },
  { id: "source", label: "Source", activeFor: ["Local", "Air", "Sea"] },
  { id: "currency", label: "Currency", activeFor: ["Local", "Air", "Sea"] },
  { id: "item", label: "Item description", activeFor: ["Local", "Air", "Sea"] },
  { id: "qty", label: "Qty", activeFor: ["Local", "Air", "Sea"] },
  { id: "base", label: "Base price", activeFor: ["Local", "Air", "Sea"] },
  { id: "other", label: "Other charges", activeFor: ["Local", "Air", "Sea"] },
  { id: "surcharge", label: "Energy surcharge", activeFor: ["Air", "Sea"] },
  { id: "insurance", label: "Insurance", activeFor: ["Sea"] },
  { id: "bank1", label: "Bank 1", activeFor: ["Local", "Air", "Sea"] },
  { id: "bank2", label: "Bank 2", activeFor: ["Air", "Sea"] },
  { id: "freight", label: "Freight", activeFor: ["Air", "Sea"] },
  { id: "customs", label: "Custom duty", activeFor: ["Air", "Sea"] },
  { id: "soncap", label: "SONCAP", activeFor: ["Air", "Sea"] },
  { id: "shipping", label: "Shipping line", activeFor: ["Sea"] },
  { id: "warehouse", label: "Terminal + warehousing", activeFor: ["Sea"] },
  { id: "agency", label: "Agency", activeFor: ["Air", "Sea"] },
  { id: "delivery", label: "Delivery", activeFor: ["Local", "Air", "Sea"] },
  { id: "markup", label: "Markup", activeFor: ["Local", "Air", "Sea"] },
  { id: "subFx", label: "Sub-total (FX)", activeFor: ["Local", "Air", "Sea"] },
  { id: "exRate", label: "Ex-rate", activeFor: ["Local", "Air", "Sea"] },
  { id: "totalNgn", label: "Total (NGN)", activeFor: ["Local"] },
  { id: "subNgn", label: "Sub-total (NGN)", activeFor: ["Air", "Sea"] },
  { id: "installation", label: "Installation", activeFor: ["Local", "Air", "Sea"] },
  { id: "commission", label: "Sales rep commission", activeFor: ["Local", "Air", "Sea"] },
  { id: "grand", label: "Grand total (NGN)", activeFor: ["Local", "Air", "Sea"] },
];

export function columnActive(id: SheetColId, source: SourceMode) {
  const column = UNIFIED_COLUMNS.find((entry) => entry.id === id);
  return column ? column.activeFor.includes(source) : true;
}

export function visibleSheetColumns(preferredCurrency?: string | null) {
  // NGN (or no preference) keeps the full default sheet.
  // Other currencies hide intermediate post-FX columns but keep Grand total (NGN).
  if (!preferredCurrency || preferredCurrency === "NGN") return UNIFIED_COLUMNS;
  return UNIFIED_COLUMNS.filter((column) => !COLUMNS_AFTER_FX.includes(column.id));
}

export const SHEET_NOTES: Record<SourceMode, string> = {
  Local: "Local sourcing. Choose any currency; exchange rates apply when the line is not NGN.",
  Air: "Airport / courier. Choose any currency; exchange rates apply when the line is not NGN.",
  Sea: "Sea freight. Choose any currency; exchange rates apply when the line is not NGN.",
};

export const ALL_SHEET_CURRENCIES = ["NGN", "USD", "EUR", "GBP", "JPY", "OTHER"] as const;
