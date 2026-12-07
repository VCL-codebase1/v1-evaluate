const parseAmount = (value: string) => Number(value.replace(/,/g, "").trim()) || 0;
const roundMoney = (value: number) => Math.round(value * 100) / 100;
import type { PricingRules } from "@/lib/commercial-types";
import { deliveryZoneMultiplier, isDeliveryZone } from "@/lib/delivery-zones";
import type { DeliveryZone, ExchangeRateTable, SheetLine } from "@/lib/types";

export type QuoteLine = SheetLine & {
  surcharge: number;
  insurance: number;
  bank: number;
  bank2: number;
  customs: number;
  agent: number;
  shipping: number;
  warehouseCharge: number;
  deliveryCharge: number;
  deliveryOutsideCharge: number;
  installationCharge: number;
  vat: number;
  withholding: number;
  commission: number;
  soncap: number;
  soncapShipment: number;
  markupAmount: number;
  systemCost: number;
  rate: number;
  unitNgn: number;
  extendedNgn: number;
};

function resolveDeliveryZone(line: SheetLine): DeliveryZone {
  if (isDeliveryZone(line.deliveryZone)) return line.deliveryZone;
  // Legacy rows that only had a manual outside amount.
  if (line.deliveryOutside?.trim() && parseAmount(line.deliveryOutside) > 0) return "outside_lagos";
  return "within_city";
}

function rateOr(rule: number, override?: string) {
  return override?.trim() ? parseAmount(override) : rule;
}

export function priceQuoteLines(lines: SheetLine[], rates: ExchangeRateTable, rules: PricingRules): QuoteLine[] {
  return lines.map((line) => {
    const base = parseAmount(line.base);
    const other = parseAmount(line.msc);
    const qty = parseAmount(line.qty);
    const method = line.source;
    const local = method === "Local" || line.sourcing === "Local";
    const freight = local ? 0 : parseAmount(line.freight);
    const sea = !local && method === "Sea";
    const courier = !local && method === "Air" && line.freightType === "Courier";
    const percent = (amount: number, rate: number) => amount * rate / 100;

    // Absolute sheet amounts (not percentages).
    const bank = parseAmount(line.bank1Amount ?? "");
    const hasExplicitZone = isDeliveryZone(line.deliveryZone);
    const zone = resolveDeliveryZone(line);
    const deliveryEntered = parseAmount(line.delivery ?? "");
    const deliveryCharge = roundMoney(deliveryEntered * (hasExplicitZone ? deliveryZoneMultiplier(zone) : 1));
    const deliveryOutsideCharge = hasExplicitZone ? 0 : parseAmount(line.deliveryOutside ?? "");
    const soncapShipment = !local && line.applySoncap ? parseAmount(line.soncapAmount ?? "") : 0;
    const soncap = qty > 0 ? soncapShipment / qty : 0;

    // Percentage-driven charges (sheet can override the rule %).
    const surchargeRate = rateOr(sea ? rules.seaSurcharge : rules.surcharge, line.surchargeRate);
    const insuranceRate = rateOr(rules.insurance, line.insuranceRate);
    const bank2Rate = rateOr(sea ? rules.seaBank : courier ? rules.courierBank : rules.airBank, line.bank2Rate);
    const surcharge = local ? 0 : percent(base, surchargeRate);
    const insurance = sea ? percent(base, insuranceRate) : 0;
    const bank2 = local ? 0 : percent(base, bank2Rate);

    // Sea duty / terminal are absolute amounts; air customs stay percentage-based.
    const customs = local
      ? 0
      : sea
        ? parseAmount(line.customsAmount ?? "")
        : percent(
          base + freight + insurance,
          rateOr(courier ? rules.courierCustoms : rules.customs, line.customsRate),
        );
    const agent = local
      ? 0
      : percent(base, rateOr(courier ? rules.courierAgency : sea ? rules.seaAgency : rules.agency, line.agencyRate));
    const shipping = sea ? percent(base, rateOr(rules.shipping, line.shippingRate)) : 0;
    const warehouseCharge = sea ? parseAmount(line.warehouse ?? "") : 0;

    const vatRate = rateOr(rules.vat, line.vatRate);
    const withholdingRate = rateOr(rules.withholding, line.withholdingRate);
    const vat = percent(base, vatRate);
    const withholding = withholdingRate ? -percent(base, withholdingRate) : 0;

    const markupRate = rateOr(
      local
        ? (line.localType === "Purchase" ? rules.localPurchaseMarkup : rules.localMarkup)
        : sea
          ? rules.seaMarkup
          : courier
            ? rules.courierMarkup
            : rules.markup,
      line.markup,
    );
    const markupAmount = percent(base + (local ? 0 : freight), markupRate);

    const rawCost = base + other + surcharge + insurance + bank + bank2 + freight + customs + agent
      + shipping + warehouseCharge + deliveryCharge + deliveryOutsideCharge + vat + withholding + soncap + markupAmount;
    const systemCost = roundMoney(rawCost);
    const rate = line.currency === "NGN"
      ? 1
      : line.exchangeRateOverride?.trim()
        ? parseAmount(line.exchangeRateOverride)
        : rates[line.currency] ?? 0;
    const unitNgn = roundMoney(rawCost * rate);
    const extendedNgn = roundMoney(rawCost * rate * qty);

    // Sea installation is an absolute amount; Local/Air stay percentage of line total.
    const installationCharge = sea
      ? parseAmount(line.installation ?? "")
      : percent(
        extendedNgn,
        rateOr(local ? rules.localInstallation : rules.installation, line.installation),
      );
    const commission = percent(extendedNgn, rules.commission);

    return {
      ...line,
      deliveryZone: zone,
      surcharge,
      insurance,
      bank,
      bank2,
      customs,
      agent,
      shipping,
      warehouseCharge,
      deliveryCharge,
      deliveryOutsideCharge,
      installationCharge,
      vat,
      withholding,
      commission,
      soncap,
      soncapShipment,
      markupAmount,
      systemCost,
      rate,
      unitNgn,
      extendedNgn,
    };
  });
}
