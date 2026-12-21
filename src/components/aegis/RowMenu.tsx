import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

export interface RowMenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  /** Set on every item to make a single-choice menu (role menuitemradio). */
  checked?: boolean;
}

/**
 * "⋯" button that opens a small action menu (edit, delete…). The menu is portaled with fixed
 * positioning so cards with overflow or transforms (sortable rows) never clip it.
 * Keyboard: Enter/Space open it, arrows move, Escape closes and returns focus.
 */
export function RowMenu({
  label,
  items,
  trigger,
  triggerClassName = "aegis-icon-btn aegis-icon-btn-hover !size-8 shrink-0",
}: {
  label: string;
  items: RowMenuItem[];
  /** Button content; defaults to the "⋯" icon. */
  trigger?: ReactNode;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const r = buttonRef.current.getBoundingClientRect();
    const menuHeight = items.length * 44 + 8;
    const below = r.bottom + 4 + menuHeight <= window.innerHeight;
    setPos({
      top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - menuHeight),
      right: Math.max(8, window.innerWidth - r.right),
    });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
    const close = () => setOpen(false);
    function onPointer(e: PointerEvent) {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !buttonRef.current?.contains(t)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open, pos]);

  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const els = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [],
    );
    const i = els.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % els.length : (i - 1 + els.length) % els.length;
    els[next]?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={triggerClassName}
      >
        {trigger ?? <MoreHorizontal className="size-4" aria-hidden />}
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKey}
              style={{ top: pos.top, right: pos.right }}
              className="fixed z-[70] min-w-36 py-1 rounded-md border border-dota-border bg-dota-panel shadow-xl animate-in fade-in zoom-in-95"
            >
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                  aria-checked={item.checked}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={`block w-full min-h-11 px-4 text-left text-sm outline-none transition-colors focus-visible:bg-dota-gold/10 ${
                    item.danger
                      ? "text-red-400 hover:bg-red-500/10"
                      : "text-stone-200 hover:bg-dota-gold/10 hover:text-dota-gold"
                  }`}
                >
                  {item.checked !== undefined ? (
                    <span aria-hidden className="inline-block w-5 text-dota-gold">
                      {item.checked ? "✓" : ""}
                    </span>
                  ) : null}
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
