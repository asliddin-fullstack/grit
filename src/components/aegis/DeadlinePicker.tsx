import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { clampInt } from "@/lib/num";
import { useT } from "@/lib/i18n/react";
import { dueDateFromRelative, relativeFromDueDate, type DeadlineUnit } from "@/lib/aegis/deadline";

// An empty value means no deadline, so the relative input starts at 0 (not a phantom 7 days).
function seedFrom(value: string): { n: number; unit: DeadlineUnit } {
  return value ? relativeFromDueDate(value) : { n: 0, unit: "days" };
}

export function DeadlinePicker({
  value,
  onChange,
  label,
}: {
  value: string; // dueDate ISO YYYY-MM-DD or ""
  onChange: (v: string) => void;
  label?: string;
}) {
  const { t } = useT();
  const [mode, setMode] = useState<"relative" | "exact">("relative");
  const init = seedFrom(value);
  const [n, setN] = useState<number>(init.n);
  const [unit, setUnit] = useState<DeadlineUnit>(init.unit);

  // When parent value clears (e.g. dialog re-opens), reseed the relative pieces
  // but stay in whichever mode the user last picked.
  useEffect(() => {
    const r = seedFrom(value);
    setN(r.n);
    setUnit(r.unit);
  }, [value]);

  function commitRelative(nextN: number, nextUnit: DeadlineUnit) {
    if (nextN <= 0) {
      onChange("");
      return;
    }
    onChange(dueDateFromRelative(nextN, nextUnit));
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-widest text-stone-400">
          {label ?? t("deadline.label")}
        </span>
        <div className="flex gap-1 text-[10px] uppercase tracking-widest">
          <button
            type="button"
            onClick={() => setMode("relative")}
            className={`px-2 py-0.5 rounded border ${
              mode === "relative"
                ? "border-dota-gold text-dota-gold"
                : "border-dota-border text-stone-400 hover:text-stone-300"
            }`}
          >
            {t("deadline.relative")}
          </button>
          <button
            type="button"
            onClick={() => setMode("exact")}
            className={`px-2 py-0.5 rounded border ${
              mode === "exact"
                ? "border-dota-gold text-dota-gold"
                : "border-dota-border text-stone-400 hover:text-stone-300"
            }`}
          >
            {t("deadline.exact")}
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange("")}
              className="px-2 py-0.5 rounded border border-dota-border text-stone-400 hover:text-dota-gold"
            >
              {t("common.clear")}
            </button>
          ) : null}
        </div>
      </div>
      {mode === "relative" ? (
        <div className="flex flex-col gap-1">
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              max={3650}
              step={1}
              value={n}
              onChange={(e) => {
                const v = clampInt(e.target.value, 0, 3650, 0);
                setN(v);
                commitRelative(v, unit);
              }}
              className="w-24 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
            <Select
              value={unit}
              onValueChange={(v) => {
                const u = v as DeadlineUnit;
                setUnit(u);
                commitRelative(n, u);
              }}
            >
              <SelectTrigger className="flex-1 uppercase">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="days" className="uppercase">
                  {t("deadline.days")}
                </SelectItem>
                <SelectItem value="months" className="uppercase">
                  {t("deadline.months")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {n > 0 ? (
            <span className="text-[10px] text-stone-400 tabular-nums">
              → {dueDateFromRelative(n, unit)}
            </span>
          ) : (
            <span className="text-[10px] text-stone-500 italic">{t("deadline.none")}</span>
          )}
        </div>
      ) : (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
        />
      )}
    </div>
  );
}
