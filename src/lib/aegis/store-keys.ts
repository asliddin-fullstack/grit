export function todayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local-time "YYYY-MM" key (never via toISOString, which is UTC). */
export function monthKey(d: Date = new Date()): string {
  return todayKey(d).slice(0, 7);
}

/** Local-time "YYYY" key. */
export function yearKey(d: Date = new Date()): string {
  return String(d.getFullYear());
}
