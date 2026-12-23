import type { ReactNode } from "react";
import { ATTRIBUTES, ATTR_META, type Attribute } from "@/lib/grit/types";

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
