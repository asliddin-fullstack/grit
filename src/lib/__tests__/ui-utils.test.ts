import { describe, it, expect } from "vitest";
import { addMonths } from "@/lib/aegis/deadline";
import { clampInt } from "@/lib/num";
import { isSafeUrl } from "@/lib/url";
import { longestStreak } from "@/components/aegis/HabitHeatmap";

const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

describe("addMonths", () => {
  it("clamps Jan 31 + 1 month to the end of February", () => {
    expect(ymd(addMonths(new Date(2025, 0, 31), 1))).toBe("2025-2-28");
    expect(ymd(addMonths(new Date(2024, 0, 31), 1))).toBe("2024-2-29");
  });
  it("keeps normal dates and crosses years", () => {
    expect(ymd(addMonths(new Date(2025, 0, 15), 1))).toBe("2025-2-15");
    expect(ymd(addMonths(new Date(2025, 10, 30), 3))).toBe("2026-2-28");
  });
});

describe("clampInt", () => {
  it("handles NaN and non-numbers", () => {
    expect(clampInt(NaN, 1, 10, 5)).toBe(5);
    expect(clampInt("abc", 1, 10, 5)).toBe(5);
    expect(clampInt(undefined, 1, 10, 5)).toBe(5);
    expect(clampInt("", 1, 10, 5)).toBe(5);
  });
  it("truncates decimals", () => {
    expect(clampInt(3.9, 1, 10, 5)).toBe(3);
    expect(clampInt("4.2", 1, 10, 5)).toBe(4);
  });
  it("clamps negatives and huge values", () => {
    expect(clampInt(-4, 0, 10, 5)).toBe(0);
    expect(clampInt(1e12, 0, 999, 5)).toBe(999);
    expect(clampInt(Infinity, 0, 999, 5)).toBe(5);
  });
});

describe("isSafeUrl", () => {
  it("accepts http(s) only", () => {
    expect(isSafeUrl("https://example.com/a")).toBe(true);
    expect(isSafeUrl("http://example.com")).toBe(true);
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("data:text/html,<script>1</script>")).toBe(false);
    expect(isSafeUrl("not a url")).toBe(false);
  });
});

describe("longestStreak", () => {
  it("counts consecutive days across a DST change", () => {
    const logs: Record<string, Record<string, true>> = {};
    for (const d of ["2025-03-08", "2025-03-09", "2025-03-10", "2025-03-11"]) logs[d] = { h: true };
    expect(longestStreak("h", logs)).toBe(4);
  });
  it("counts across fall-back DST and breaks on gaps", () => {
    const logs: Record<string, Record<string, true>> = {};
    for (const d of ["2025-11-01", "2025-11-02", "2025-11-03", "2025-11-05"]) logs[d] = { h: true };
    expect(longestStreak("h", logs)).toBe(3);
  });
});
