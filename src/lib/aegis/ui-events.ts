// Tiny event bus for opening UI dialogs from anywhere (keyboard shortcuts, the tour, the
// dashboard). A request made before the page that owns the dialog has mounted (e.g. right
// after navigating to it) is kept and delivered when that page subscribes.
export type DialogKind = "habit" | "quest" | "tome" | "timer" | "settings";

const handlers = new Map<DialogKind, Set<() => void>>();
const pending = new Set<DialogKind>();

export function openDialog(kind: DialogKind) {
  const subs = handlers.get(kind);
  if (subs && subs.size > 0) subs.forEach((h) => h());
  else pending.add(kind);
}

export function onOpenDialog(kind: DialogKind, handler: () => void) {
  let subs = handlers.get(kind);
  if (!subs) {
    subs = new Set();
    handlers.set(kind, subs);
  }
  subs.add(handler);
  if (pending.delete(kind)) handler();
  return () => {
    subs.delete(handler);
  };
}
