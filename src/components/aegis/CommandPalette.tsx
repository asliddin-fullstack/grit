import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";

const ROUTES: Array<{ to: string; label: string; hint: string }> = [
  { to: "/", label: "Dashboard", hint: "Hero overview" },
  { to: "/quests", label: "Quest Log", hint: "Manage quests" },
  { to: "/habits", label: "Habits", hint: "Daily checklist" },
  { to: "/library", label: "Library", hint: "Books" },
  { to: "/shop", label: "Secret Shop", hint: "Spend coins" },
  { to: "/timer", label: "Match Timer", hint: "Start session" },
  { to: "/trophies", label: "Trophy Wall", hint: "Achievements" },
];

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const nav = useNavigate();

  const filtered = ROUTES.filter(
    (r) => r.label.toLowerCase().includes(q.toLowerCase()) || r.to.includes(q.toLowerCase()),
  );

  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        const choice = filtered[idx];
        if (choice) {
          e.preventDefault();
          onOpenChange(false);
          nav({ to: choice.to });
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, idx, nav, onOpenChange]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-md flex items-start justify-center pt-[15vh] px-4 animate-fade-in"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-dota-panel border-2 border-dota-gold/50 rounded-lg shadow-[0_0_60px_-10px_var(--dota-gold)] animate-scale-in"
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          placeholder="Go to…"
          className="w-full bg-transparent border-b border-dota-border px-4 py-3 text-sm text-foreground focus:outline-none"
        />
        <ul className="max-h-72 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <li className="px-4 py-3 text-xs text-muted-foreground">No matches.</li>
          ) : (
            filtered.map((r, i) => (
              <li key={r.to}>
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => {
                    onOpenChange(false);
                    nav({ to: r.to });
                  }}
                  className={`w-full text-left px-4 py-2 flex justify-between items-center text-sm ${
                    i === idx ? "bg-dota-gold/15 text-dota-gold" : "text-foreground/80"
                  }`}
                >
                  <span className="font-display uppercase tracking-wider text-xs">{r.label}</span>
                  <span className="text-[10px] text-muted-foreground">{r.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="border-t border-dota-border px-4 py-2 text-[10px] text-muted-foreground flex justify-between">
          <span>↑↓ to navigate</span>
          <span>Enter to select · Esc to close</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
