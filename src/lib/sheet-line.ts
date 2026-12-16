import { currencyFor } from "@/lib/estimation";
import type { SheetLine, SourceMode } from "@/lib/types";

export function isLocalSource(line: Pick<SheetLine, "source" | "sourcing">) {
  return line.source === "Local" || line.sourcing === "Local";
}

export function blankSheetLine(id: string, source: SourceMode = "Local"): SheetLine {
  return {
    id,
    item: "",
    source,
    currency: currencyFor(source),
    qty: "1",
    requestedQty: "",
    base: "",
    freight: "",
    msc: "",
    itemNumber: "",
    manufacturer: "",
    model: "",
    partNumber: "",
    specification: "",
    unit: "",
    supplier: "",
    sourcing: source === "Local" ? "Local" : "Foreign",
    delivery: "",
    deliveryOutside: "",
    deliveryZone: "within_city",
    exchangeRateOverride: "",
    otherCurrencyCode: "",
    warehouse: "",
    markup: "",
    installation: "",
    applySoncap: false,
    applyVat: false,
    bank1Amount: "",
    bank2Rate: "",
    surchargeRate: "",
    insuranceRate: "",
    vatRate: "",
    withholdingRate: "",
    customsRate: "",
    customsAmount: "",
    agencyRate: "",
    shippingRate: "",
    soncapAmount: "",
    freightType: "Airport",
    localType: "Purchase",
  };
}

export function applySource(line: SheetLine, source: SourceMode): SheetLine {
  const local = source === "Local";
  return {
    ...line,
    source,
    sourcing: local ? "Local" : "Foreign",
    // Keep the selected currency across Local / Air / Freight; only seed a default when empty.
    currency: line.currency || currencyFor(source),
    localType: local ? "Purchase" : line.localType,
    freightType: source === "Air" ? "Airport" : line.freightType,
  };
}
