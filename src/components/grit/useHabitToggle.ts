import { useCallback } from "react";
import { toast } from "sonner";
import { grit, todayKey } from "@/lib/grit/store";
import { feedback } from "@/lib/grit/feedback";
import { isDueOn } from "@/lib/grit/schedule";
import type { Habit } from "@/lib/grit/types";
import { useT } from "@/lib/i18n/react";

/**
 * Check or uncheck a habit for a day. Checking shows a toast with Undo (which un-checks and
 * refunds exactly what was paid). Returns true when the habit was just checked.
 */
export function useHabitToggle() {
  const { t } = useT();
  return useCallback(
    (h: Habit, date: string, checked: boolean): boolean => {
      const r = grit.toggleHabit(h.id, date);
      if (!r.ok) {
        if (r.reason) toast.error(r.reason);
        return false;
      }
      if (checked) return false;
      const s = grit.getState();
      const due = s.habits.filter((x) => isDueOn(x, s.habitLogs, date));
      if (date === todayKey() && due.length > 1 && due.every((x) => s.habitLogs[date]?.[x.id])) {
        // The last habit of the day: a bigger moment than a single check.
        feedback.rankUp(s.settings);
        toast.success(t("today.allDoneToast", { n: due.length }), { icon: "🎉" });
        return true;
      }
      toast.success(t("habits.checked", { name: h.name, xp: h.xpPerCheck }), {
        action: {
          label: t("common.undo"),
          onClick: () => {
            const u = grit.toggleHabit(h.id, date);
            if (!u.ok && u.reason) toast.error(u.reason);
          },
        },
      });
      return true;
    },
    [t],
  );
}
