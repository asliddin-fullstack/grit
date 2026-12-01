// Tiny event bus for opening UI dialogs from anywhere (e.g. keyboard shortcuts).
export type DialogKind = "habit" | "quest" | "tome";

const target =
  typeof window !== "undefined" ? new EventTarget() : null;

const EVENT = "aegis:open-dialog";

export function openDialog(kind: DialogKind) {
  if (!target) return;
  target.dispatchEvent(new CustomEvent<DialogKind>(EVENT, { detail: kind }));
}

export function onOpenDialog(kind: DialogKind, handler: () => void) {
  if (!target) return () => {};
  const fn = (e: Event) => {
    if ((e as CustomEvent<DialogKind>).detail === kind) handler();
  };
  target.addEventListener(EVENT, fn);
  return () => target.removeEventListener(EVENT, fn);
}
