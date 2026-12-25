import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { Modal } from "./Modal";
import { useT } from "@/lib/i18n/react";
import { openDialog } from "@/lib/grit/ui-events";
import type { MessageKey } from "@/lib/i18n";

const ROUTES = [
  { to: "/", id: "dashboard" },
  { to: "/quests", id: "quests" },
  { to: "/habits", id: "habits" },
  { to: "/review", id: "review" },
  { to: "/library", id: "library" },
  { to: "/shop", id: "shop" },
  { to: "/timer", id: "timer" },
  { to: "/trophies", id: "trophies" },
] as const;

// The timer is a dialog, not a page: open it where the user already is.
function go(nav: ReturnType<typeof useNavigate>, to: string) {
  if (to === "/timer") openDialog("timer");
  else void nav({ to });
}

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
  const { t } = useT();

  const routes = ROUTES.map((r) => ({
    to: r.to,
    label: t(`nav.${r.id}` as MessageKey),
    hint: t(`cmd.hint.${r.id}` as MessageKey),
  }));
  const filtered = routes.filter(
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
      if (e.key === "ArrowDown") {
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
          go(nav, choice.to);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, idx, nav, onOpenChange]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <Modal
      open
      onClose={() => onOpenChange(false)}
      label={t("cmd.label")}
      overlayClassName="fixed inset-0 z-[200] bg-black/75 backdrop-blur-md flex items-start justify-center pt-[15vh] px-4 animate-fade-in"
      className="w-full max-w-md bg-grit-panel border-2 border-grit-gold/50 rounded-lg shadow-[0_0_60px_-10px_var(--grit-gold)] animate-scale-in outline-none"
    >
      <div>
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          placeholder={t("cmd.placeholder")}
          className="w-full bg-transparent border-b border-grit-border px-4 py-3 text-sm text-foreground focus:outline-none"
        />
        <ul className="max-h-72 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <li className="px-4 py-3 text-xs text-muted-foreground">{t("cmd.none")}</li>
          ) : (
            filtered.map((r, i) => (
              <li key={r.to}>
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => {
                    onOpenChange(false);
                    go(nav, r.to);
                  }}
                  className={`w-full text-left px-4 py-2 flex justify-between items-center text-sm ${
                    i === idx ? "bg-grit-gold/15 text-grit-gold" : "text-foreground/80"
                  }`}
                >
                  <span className="font-display uppercase tracking-wider text-xs">{r.label}</span>
                  <span className="text-[11px] text-muted-foreground">{r.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="border-t border-grit-border px-4 py-2 text-[11px] text-muted-foreground flex justify-between">
          <span>{t("cmd.navigate")}</span>
          <span>{t("cmd.select")}</span>
        </div>
        <div className="border-t border-grit-border px-4 py-2 text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
          {(
            [
              ["N", "cmd.keyHabit"],
              ["Q", "cmd.keyQuest"],
              ["B", "cmd.keyBook"],
              ["/", "cmd.keySearch"],
            ] as const
          ).map(([k, label]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <kbd className="min-w-5 px-1 rounded border border-grit-border text-center font-mono text-stone-300">
                {k}
              </kbd>
              {t(label)}
            </span>
          ))}
        </div>
      </div>
    </Modal>,
    document.body,
  );
}
