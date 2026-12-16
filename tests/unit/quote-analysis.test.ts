import { DEFAULT_RULES } from "@/lib/commercial-types";
import { priceQuoteLines } from "@/lib/quote-analysis";
import type { SheetLine } from "@/lib/types";

const rates = { NGN: 1, USD: 1500, EUR: 1675, GBP: 2000, JPY: 10, OTHER: 0 };
const item: SheetLine = {
  id: "1", item: "Glassware", source: "Local", sourcing: "Local", localType: "Purchase",
  currency: "NGN", qty: "10", base: "200000", freight: "", msc: "",
};

it("starts new organizations without workbook sample percentages", () => {
  expect(Object.values(DEFAULT_RULES).every((rate) => rate === 0)).toBe(true);
});

it("uses absolute bank, delivery, and percentage markup on local lines", () => {
  const rules = { ...DEFAULT_RULES, localPurchaseMarkup: 25, commission: 1 };
  const [line] = priceQuoteLines([{
    ...item,
    bank1Amount: "700",
    delivery: "2000",
    markup: "25",
  }], rates, rules);
  expect(line.bank).toBe(700);
  expect(line.deliveryCharge).toBe(2000);
  expect(line.systemCost).toBe(252700);
  expect(line.extendedNgn).toBe(2527000);
  expect(line.commission).toBe(25270);
});

it("prices air courier charges from configured percentages and absolute inputs", () => {
  const rules = { ...DEFAULT_RULES, surcharge: 0.25, courierBank: 0.35, courierCustoms: 10.5, courierAgency: 4, courierMarkup: 25 };
  const [line] = priceQuoteLines([{
    ...item,
    source: "Air",
    sourcing: "Foreign",
    freightType: "Courier",
    currency: "USD",
    base: "2000",
    freight: "360",
    bank1Amount: "50",
    delivery: "20",
    markup: "25",
  }], rates, rules);
  expect(line.surcharge).toBe(5);
  expect(line.bank).toBe(50);
  expect(line.bank2).toBe(7);
  expect(line.customs).toBeCloseTo(247.8);
  expect(line.agent).toBe(80);
  expect(line.deliveryCharge).toBe(20);
  expect(line.systemCost).toBeCloseTo(3359.8);
  expect(line.extendedNgn).toBe(50397000);
});

it("treats sea duty, warehouse, delivery, installation, and SONCAP as absolute amounts", () => {
  const rules = { ...DEFAULT_RULES, seaSurcharge: 0.25, insurance: 1, seaBank: 0.35, shipping: 10, seaAgency: 5, seaMarkup: 25, commission: 1 };
  const [line] = priceQuoteLines([{
    ...item,
    source: "Sea",
    sourcing: "Foreign",
    currency: "GBP",
    base: "100",
    freight: "0",
    bank1Amount: "2",
    applySoncap: true,
    soncapAmount: "750",
    customsAmount: "24.5",
    warehouse: "5",
    delivery: "1",
    installation: "50",
    markup: "25",
  }], rates, rules);
  expect(line.soncapShipment).toBe(750);
  expect(line.soncap).toBe(75);
  expect(line.customs).toBe(24.5);
  expect(line.warehouseCharge).toBe(5);
  expect(line.deliveryCharge).toBe(1);
  expect(line.installationCharge).toBe(50);
  expect(line.systemCost).toBeCloseTo(249.1);
  expect(line.extendedNgn).toBe(4982000);
  expect(line.commission).toBe(49820);
});

it("applies per-line exchange rates and editable VAT/WHT percentages", () => {
  const rules = { ...DEFAULT_RULES, vat: 7.5, withholding: 5 };
  const [line] = priceQuoteLines([{
    ...item,
    source: "Sea",
    sourcing: "Foreign",
    currency: "GBP",
    base: "100",
    qty: "2",
    exchangeRateOverride: "1800",
    delivery: "5",
    warehouse: "7",
    vatRate: "7.5",
    withholdingRate: "5",
  }], rates, rules);
  expect(line.rate).toBe(1800);
  expect(line.vat).toBe(7.5);
  expect(line.withholding).toBe(-5);
  expect(line.deliveryCharge).toBe(5);
  expect(line.warehouseCharge).toBe(7);
  expect(line.extendedNgn).toBe(412200);
  expect(rates.GBP).toBe(2000);
});

it("lets reps override VAT and WHT on any source", () => {
  const rules = { ...DEFAULT_RULES, vat: 7.5, withholding: 5 };
  const [standard, foreign] = priceQuoteLines([
    { ...item, localType: "Standard", base: "1000", qty: "1", vatRate: "7.5", withholdingRate: "5" },
    { ...item, id: "2", source: "Air", sourcing: "Foreign", base: "1000", qty: "1", vatRate: "7.5", withholdingRate: "5" },
  ], rates, rules);
  expect(standard.vat).toBe(75);
  expect(standard.withholding).toBe(-50);
  expect(foreign.vat).toBe(75);
  expect(foreign.withholding).toBe(-50);
});

it("keeps pack quantity as the line multiplier when requested quantity differs", () => {
  const [line] = priceQuoteLines([{ ...item, qty: "4", requestedQty: "10" }], rates, DEFAULT_RULES);
  expect(line.extendedNgn).toBe(800000);
  expect(line.requestedQty).toBe("10");
});

it("supports yen and a named other currency with a per-item rate", () => {
  const [yen, other] = priceQuoteLines([
    { ...item, source: "Sea", sourcing: "Foreign", currency: "JPY", base: "100", qty: "1" },
    { ...item, id: "2", source: "Sea", sourcing: "Foreign", currency: "OTHER", otherCurrencyCode: "CHF", exchangeRateOverride: "1850", base: "100", qty: "1" },
  ], rates, DEFAULT_RULES);
  expect(yen.extendedNgn).toBe(1000);
  expect(other.extendedNgn).toBe(185000);
});
