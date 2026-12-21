import { useCallback } from "react";
import { toast } from "sonner";
import { aegis } from "@/lib/aegis/store";
import type { Habit } from "@/lib/aegis/types";
import { useT } from "@/lib/i18n/react";

/**
 * Check or uncheck a habit for a day. Checking shows a toast with Undo (which un-checks and
 * refunds exactly what was paid). Returns true when the habit was just checked.
 */
export function useHabitToggle() {
  const { t } = useT();
  return useCallback(
    (h: Habit, date: string, checked: boolean): boolean => {
      const r = aegis.toggleHabit(h.id, date);
      if (!r.ok) {
        if (r.reason) toast.error(r.reason);
        return false;
      }
      if (checked) return false;
      toast.success(t("habits.checked", { name: h.name, xp: h.xpPerCheck }), {
        action: {
          label: t("common.undo"),
          onClick: () => {
            const u = aegis.toggleHabit(h.id, date);
            if (!u.ok && u.reason) toast.error(u.reason);
          },
        },
      });
      return true;
    },
    [t],
  );
}
