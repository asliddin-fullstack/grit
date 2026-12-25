import { toast } from "sonner";
import { grit, type RemovableKind } from "./store";
import { tNow } from "@/lib/i18n";

/** Deletes right away and offers Undo in the toast, instead of asking "are you sure?" first. */
export function deleteWithUndo(kind: RemovableKind, id: string, name: string) {
  const undo = grit.remove(kind, id);
  if (!undo) return;
  toast(tNow("common.deleted", { name }), {
    duration: 6000,
    action: { label: tNow("common.undo"), onClick: undo },
  });
}
