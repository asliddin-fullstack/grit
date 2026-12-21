import { useEffect, useState } from "react";

export type ViewMode = "list" | "grid";

export function useViewMode(
  key: string,
  initial: ViewMode = "list",
): [ViewMode, (m: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>(initial);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const v = localStorage.getItem(key);
    if (v === "list" || v === "grid") setMode(v);
  }, [key]);
  const update = (m: ViewMode) => {
    setMode(m);
    if (typeof window !== "undefined") localStorage.setItem(key, m);
  };
  return [mode, update];
}

export function ViewToggle({
  mode,
  onChange,
}: {
  mode: ViewMode;
  onChange: (m: ViewMode) => void;
}) {
  const base =
    "size-7 aegis-touch flex items-center justify-center rounded border text-xs transition-colors";
  const on = "bg-dota-gold/15 border-dota-gold/50 text-dota-gold";
  const off = "border-dota-border text-stone-500 hover:text-stone-300";
  return (
    <div className="flex gap-1" role="group" aria-label="View mode">
      <button
        type="button"
        onClick={() => onChange("list")}
        className={`${base} ${mode === "list" ? on : off}`}
        aria-label="List view"
        aria-pressed={mode === "list"}
        title="List view"
      >
        ☰
      </button>
      <button
        type="button"
        onClick={() => onChange("grid")}
        className={`${base} ${mode === "grid" ? on : off}`}
        aria-label="Grid view"
        aria-pressed={mode === "grid"}
        title="Grid view"
      >
        ▦
      </button>
    </div>
  );
}
