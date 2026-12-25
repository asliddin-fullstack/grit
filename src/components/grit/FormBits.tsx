import type { ReactNode } from "react";
import {
  ATTRIBUTES,
  ATTR_META,
  type Attribute,
  type HabitSchedule,
  type QuestRepeat,
} from "@/lib/grit/types";
import { useT } from "@/lib/i18n/react";
import { WEEK, weekdayName } from "@/lib/grit/schedule";

export const INPUT =
  "w-full min-h-10 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-grit-gold/70";

/** A labelled form field with an optional hint under it. */
export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className="text-xs font-medium text-stone-300">{label}</span>
      {children}
      {hint ? <span className="text-[11px] text-stone-500">{hint}</span> : null}
    </label>
  );
}

/** The five attributes as coloured buttons; one is always chosen. */
export function AttributePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Attribute;
  onChange: (a: Attribute) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-stone-300" id="attr-picker-label">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby="attr-picker-label"
        className="grid grid-cols-5 gap-1.5"
      >
        {ATTRIBUTES.map((a) => {
          const m = ATTR_META[a];
          const on = value === a;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={on}
              title={m.full}
              onClick={() => onChange(a)}
              className={`min-h-10 rounded border text-xs font-semibold tracking-wider transition-colors ${
                on ? "bg-grit-bg" : "border-grit-border text-stone-400 hover:text-stone-200"
              }`}
              style={
                on
                  ? {
                      borderColor: m.color,
                      color: m.color,
                      boxShadow: `inset 0 0 0 1px ${m.color}`,
                    }
                  : undefined
              }
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DialogButtons({
  onCancel,
  cancel,
  submit,
  disabled,
}: {
  onCancel: () => void;
  cancel: string;
  submit: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="min-h-10 px-4 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
      >
        {cancel}
      </button>
      <button
        type="submit"
        disabled={disabled}
        className="min-h-10 px-5 text-xs uppercase tracking-widest font-display bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {submit}
      </button>
    </div>
  );
}

/** Every day / chosen weekdays / N times a week. */
export function SchedulePicker({
  value,
  onChange,
}: {
  value: HabitSchedule;
  onChange: (s: HabitSchedule) => void;
}) {
  const { t, lang } = useT();
  const kinds: { kind: HabitSchedule["kind"]; label: string }[] = [
    { kind: "daily", label: t("sched.daily") },
    { kind: "days", label: t("sched.days") },
    { kind: "weekly", label: t("sched.weekly") },
  ];
  const chip = (on: boolean) =>
    `min-h-10 rounded border text-xs transition-colors ${
      on
        ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
        : "border-grit-border text-stone-400 hover:text-stone-200"
    }`;
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={t("sched.label")}>
      <span className="text-xs font-medium text-stone-300">{t("sched.label")}</span>
      <div className="grid grid-cols-3 gap-1.5">
        {kinds.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={value.kind === k.kind}
            onClick={() => {
              if (k.kind === value.kind) return;
              if (k.kind === "days") onChange({ kind: "days", days: [1, 3, 5] });
              else if (k.kind === "weekly") onChange({ kind: "weekly", times: 3 });
              else onChange({ kind: "daily" });
            }}
            className={`${chip(value.kind === k.kind)} px-2`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {value.kind === "days" ? (
        <div className="grid grid-cols-7 gap-1">
          {WEEK.map((d) => {
            const on = value.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={weekdayName(d, lang, "short")}
                onClick={() => {
                  const days = on ? value.days.filter((x) => x !== d) : [...value.days, d];
                  // At least one day, and all seven is just "every day".
                  if (days.length === 0) return;
                  onChange(days.length === 7 ? { kind: "daily" } : { kind: "days", days });
                }}
                className={`${chip(on)} capitalize`}
              >
                {weekdayName(d, lang, "short").slice(0, 2)}
              </button>
            );
          })}
        </div>
      ) : null}
      {value.kind === "weekly" ? (
        <div className="grid grid-cols-6 gap-1">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value.times === n}
              aria-label={t("sched.timesN", { n })}
              onClick={() => onChange({ kind: "weekly", times: n })}
              className={`${chip(value.times === n)} tabular-nums`}
            >
              {n}×
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One-tap examples for an empty list, so a new user sees what belongs there. */
export function Starters({
  hint,
  items,
}: {
  hint: string;
  items: { label: string; onAdd: () => void }[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-stone-400">{hint}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            onClick={it.onAdd}
            className="min-h-9 px-3 rounded-full border border-grit-border text-xs text-stone-300 hover:border-grit-gold/60 hover:text-grit-gold transition-colors"
          >
            + {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Never / daily / weekly / monthly, for quests that come back after they're claimed. */
export function RepeatPicker({
  value,
  onChange,
}: {
  value: QuestRepeat | undefined;
  onChange: (r: QuestRepeat | undefined) => void;
}) {
  const { t } = useT();
  const opts: { v: QuestRepeat | undefined; label: string }[] = [
    { v: undefined, label: t("repeat.never") },
    { v: "daily", label: t("repeat.daily") },
    { v: "weekly", label: t("repeat.weekly") },
    { v: "monthly", label: t("repeat.monthly") },
  ];
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={t("repeat.label")}>
      <span className="text-xs font-medium text-stone-300">{t("repeat.label")}</span>
      <div className="grid grid-cols-4 gap-1.5">
        {opts.map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            className={`min-h-10 rounded border text-xs transition-colors ${
              value === o.v
                ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
                : "border-grit-border text-stone-400 hover:text-stone-200"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
