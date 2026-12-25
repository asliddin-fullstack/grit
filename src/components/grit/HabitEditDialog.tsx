import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { grit } from "@/lib/grit/store";
import {
  ATTRIBUTES,
  ATTR_META,
  type Attribute,
  type CoinTier,
  type Habit,
  type HabitSchedule,
} from "@/lib/grit/types";
import { scheduleOf } from "@/lib/grit/schedule";
import { SchedulePicker } from "./FormBits";
import { autoCoinReward } from "@/lib/grit/exchange";
import { habitReward } from "@/lib/grit/rewards";
import { parseTags } from "@/lib/grit/tags";
import { DeadlinePicker } from "./DeadlinePicker";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";

const TIERS: CoinTier[] = ["gold", "silver", "bronze"];

export function HabitEditDialog({
  habit,
  open,
  onOpenChange,
}: {
  habit: Habit | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t: tr } = useT();
  const [name, setName] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("vit");
  const [xpPerCheck, setXpPerCheck] = useState(5);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(0);
  const [coinTouched, setCoinTouched] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [schedule, setSchedule] = useState<HabitSchedule>({ kind: "daily" });

  useEffect(() => {
    if (!habit) return;
    setName(habit.name);
    setAttribute(habit.attribute);
    setXpPerCheck(habit.xpPerCheck);
    setTagsInput((habit.tags ?? []).join(" "));
    const reward = habitReward(habit);
    setCoinTier(reward.tier);
    setCoinAmount(reward.amount);
    setCoinTouched(true);
    setDueDate(habit.dueDate ?? "");
    setSchedule(scheduleOf(habit));
  }, [habit, open]);

  // Auto-sync coin amount to XP when user hasn't manually touched it
  useEffect(() => {
    if (coinTouched) return;
    const auto = autoCoinReward(xpPerCheck);
    setCoinTier(auto.tier);
    setCoinAmount(auto.amount);
  }, [xpPerCheck, coinTouched]);

  if (!habit) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-grit-panel border-grit-border max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-grit-gold text-sm">
            {tr("dlg.editHabit")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            grit.updateHabit(habit.id, {
              name: name.trim(),
              attribute,
              xpPerCheck: Math.max(1, xpPerCheck),
              tags: parseTags(tagsInput),
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
              dueDate: dueDate || undefined,
              schedule: schedule.kind === "daily" ? undefined : schedule,
            });
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-stone-400">
              {tr("dlg.name")}
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-widest text-stone-400">
                {tr("dlg.attribute")}
              </span>
              <Select value={attribute} onValueChange={(v) => setAttribute(v as Attribute)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ATTRIBUTES.map((a) => (
                    <SelectItem key={a} value={a}>
                      {ATTR_META[a].full}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-widest text-stone-400">
                {tr("dlg.xpPerCheck")}
              </span>
              <input
                type="number"
                min={1}
                value={xpPerCheck}
                onChange={(e) => setXpPerCheck(clampInt(e.target.value, 1, 1000000, 1))}
                className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
              />
            </label>
          </div>
          <SchedulePicker value={schedule} onChange={setSchedule} />
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-stone-400">
              {tr("dlg.tags")}
            </span>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-stone-400">
              {tr("dlg.coinReward")} {coinTouched ? "" : tr("dlg.auto")}
            </span>
            <div className="flex gap-2">
              <Select
                value={coinTier}
                onValueChange={(v) => {
                  setCoinTier(v as CoinTier);
                  setCoinTouched(true);
                }}
              >
                <SelectTrigger className="flex-1 uppercase">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIERS.map((t) => (
                    <SelectItem key={t} value={t} className="uppercase">
                      {tr(`coin.${t}` as MessageKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                type="number"
                min={0}
                value={coinAmount}
                onChange={(e) => {
                  setCoinAmount(clampInt(e.target.value, 0, 1000000, 0));
                  setCoinTouched(true);
                }}
                className="w-24 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
              />
              {coinTouched ? (
                <button
                  type="button"
                  onClick={() => setCoinTouched(false)}
                  className="text-[11px] uppercase tracking-widest px-2 border border-grit-border rounded text-stone-400 hover:text-grit-gold"
                  title={tr("dlg.resetAuto")}
                >
                  {tr("dlg.autoBtn")}
                </button>
              ) : null}
            </div>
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
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded"
            >
              {tr("common.save")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
