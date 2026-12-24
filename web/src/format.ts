const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** Integer pence as pounds, for example 125050 -> "£1,250.50". */
export function formatPence(pence: number): string {
  return gbp.format(pence / 100);
}

/** A UTC timestamp shown in the account's own time zone. */
export function formatPlacedAt(placedAt: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(placedAt));
}
