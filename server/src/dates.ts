const londonDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date (YYYY-MM-DD) at Lumen's head office in London. */
export function today(now: Date = new Date()): string {
  return londonDate.format(now);
}
