import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/react";
import { clampInt } from "@/lib/num";
import { aegis } from "@/lib/aegis/store";
import type { Goal } from "@/lib/aegis/types";
import { DeadlinePicker } from "./DeadlinePicker";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function GoalEditDialog({
  goal,
  open,
  onOpenChange,
}: {
  goal: Goal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [current, setCurrent] = useState(0);
  const [target, setTarget] = useState(100);
  const [unit, setUnit] = useState("%");
  const [dueDate, setDueDate] = useState("");
  const { t: tr } = useT();

  useEffect(() => {
    if (!goal) return;
    setTitle(goal.title);
    setCurrent(goal.current);
    setTarget(goal.target);
    setUnit(goal.unit);
    setDueDate(goal.dueDate ?? "");
  }, [goal, open]);

  if (!goal) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            {tr("goals.editTitle")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const t = Math.max(1, target);
            aegis.updateGoal(goal.id, {
              title: title.trim(),
              current: Math.max(0, Math.min(t, current)),
              target: t,
              unit: unit.trim() || "%",
              dueDate: dueDate || undefined,
            });
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              {tr("goals.fieldTitle")}
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                {tr("goals.current")}
              </span>
              <input
                type="number"
                value={current}
                onChange={(e) => setCurrent(clampInt(e.target.value, 0, 1000000000, 0))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                {tr("goals.target")}
              </span>
              <input
                type="number"
                min={1}
                value={target}
                onChange={(e) => setTarget(clampInt(e.target.value, 1, 1000000000, 1))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                {tr("goals.unit")}
              </span>
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
          </div>
          <DeadlinePicker value={dueDate} onChange={setDueDate} />
          <DialogFooter>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3 py-2 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
            >
              {tr("common.cancel")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              {tr("common.save")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
