import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name for the dialog. */
  label: string;
  /** Classes for the full-screen overlay (positioning, z-index, backdrop). */
  overlayClassName?: string;
  /** Classes for the dialog panel. */
  className?: string;
  closeOnOverlayClick?: boolean;
  children: ReactNode;
}

/**
 * Shared accessible modal: role="dialog" + aria-modal, Escape closes, Tab is trapped inside,
 * and focus returns to the previously focused element on close.
 */
export function Modal({ open, ...rest }: ModalProps) {
  if (!open || typeof document === "undefined") return null;
  // Portal to <body> so `position: fixed` is never trapped by a transformed ancestor
  // (e.g. a sortable row).
  return createPortal(<ModalInner {...rest} />, document.body);
}

function ModalInner({
  onClose,
  label,
  overlayClassName = "fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4",
  className,
  closeOnOverlayClick = true,
  children,
}: Omit<ModalProps, "open">) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const overlay = overlayRef.current;
    if (!panel || !overlay) return;

    if (!panel.contains(document.activeElement)) {
      (panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel).focus();
    }

    // Native listener: React synthetic events would also bubble from portaled children
    // (e.g. open Select menus), which must handle their own Escape.
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (!panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
    overlay.addEventListener("keydown", onKey);
    return () => {
      overlay.removeEventListener("keydown", onKey);
      if (previous && document.contains(previous)) previous.focus();
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      className={overlayClassName}
      // React events bubble through portals; keep drag sensors and row handlers of the
      // owning component from reacting to interaction inside the modal.
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={className}
      >
        {children}
      </div>
    </div>
  );
}
