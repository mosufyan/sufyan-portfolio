interface OrderableAnnouncement {
  /** Label the owner typed, e.g. "OCTOBER 2026". */
  date: string;
  scheduledAtMs: number | null;
  createdAtMs?: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Months since year 0 for a "MONTH YEAR" label, or 0 when it cannot be read. */
function monthYearRank(label: string): number {
  const match = /\b([a-z]{3})[a-z]*\.?\s+(\d{4})\b/i.exec(label);
  const month = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1;
  return match && month >= 0 ? Number(match[2]) * 12 + month : 0;
}

/** Newest first: publish time, then created time, then the month on the label. */
export function compareAnnouncementsForVisitors(
  a: OrderableAnnouncement,
  b: OrderableAnnouncement
): number {
  return (
    (b.scheduledAtMs || 0) - (a.scheduledAtMs || 0) ||
    (b.createdAtMs || 0) - (a.createdAtMs || 0) ||
    monthYearRank(b.date) - monthYearRank(a.date)
  );
}
