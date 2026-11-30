import type { DeliveryZone } from "@/lib/types";

export const DELIVERY_ZONE_OPTIONS: { value: DeliveryZone; label: string }[] = [
  { value: "within_city", label: "Within city" },
  { value: "outside_lagos", label: "Outside Lagos" },
  { value: "outside_state", label: "Outside state" },
  { value: "none", label: "No delivery" },
];

export function isDeliveryZone(value: unknown): value is DeliveryZone {
  return value === "within_city" || value === "outside_lagos" || value === "outside_state" || value === "none";
}

/** Multiplier applied to the rule-based city delivery charge. */
export function deliveryZoneMultiplier(zone: DeliveryZone | undefined) {
  if (zone === "none") return 0;
  if (zone === "outside_lagos") return 2;
  if (zone === "outside_state") return 3;
  return 1;
}
