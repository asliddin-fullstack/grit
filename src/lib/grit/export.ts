// "Download my data": a full JSON copy and a CSV of habit check-ins. Pure except `download`.
import type { GritState } from "./types";

/** The whole hero as JSON, minus secrets (connected-app keys never leave the account). */
export function exportJson(state: GritState): string {
  const integrations = Object.fromEntries(
    Object.entries(state.settings.integrations ?? {}).map(([id, v]) => [
      id,
      v ? { ...v, key: undefined } : v,
    ]),
  );
  const copy = {
    exportedAt: new Date().toISOString(),
    app: "Grit",
    ...state,
    settings: { ...state.settings, integrations },
  };
  return JSON.stringify(copy, null, 2);
}

function cell(v: string | number): string {
  const s = String(v);
  // Quote anything with a comma, quote or newline; a leading = + - @ is neutralised so
  // spreadsheet apps don't run it as a formula.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per habit check: date, habit, attribute, XP and coins paid. Oldest first. */
export function habitsCsv(state: GritState): string {
  const byId = new Map(state.habits.map((h) => [h.id, h]));
  const rows: string[] = ["date,habit,attribute,xp,coins,coin_tier"];
  for (const date of Object.keys(state.habitLogs).sort()) {
    for (const hid of Object.keys(state.habitLogs[date])) {
      const h = byId.get(hid);
      const paid = state.habitAwards?.[date]?.[hid];
      rows.push(
        [
          date,
          h?.name ?? "(deleted habit)",
          (paid?.attribute ?? h?.attribute ?? "").toUpperCase(),
          paid?.xp ?? h?.xpPerCheck ?? 0,
          paid?.amount ?? 0,
          paid?.tier ?? "",
        ]
          .map(cell)
          .join(","),
      );
    }
  }
  return rows.join("\n") + "\n";
}

/** Saves text as a file in the browser. */
export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
