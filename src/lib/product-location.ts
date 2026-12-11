export const productLocations = ["unknown", "almaty", "austria"] as const;
export type ProductLocation = typeof productLocations[number];

export function normalizeProductLocation(value: unknown): ProductLocation {
  return value === "almaty" || value === "austria" ? value : "unknown";
}

export function productLocationLabel(value: unknown, available = false): string {
  switch (normalizeProductLocation(value)) {
    case "almaty": return available ? "In stock · Ready to ship" : "Location: In Stock";
    case "austria": return available ? "Ships from Vienna, Austria" : "Location: Vienna, Austria";
    default: return "";
  }
}
