/** Parse any input into an integer within [min, max]; non-finite input yields `fallback`. */
export function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (v === "" || v === null || v === undefined) return fallback;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}
