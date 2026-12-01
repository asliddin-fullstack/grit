import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { aegis } from "@/lib/aegis/store";
import {
  ATTRIBUTES,
  ATTR_META,
  type Attribute,
  type CoinTier,
  type Habit,
} from "@/lib/aegis/types";
import { autoCoinReward } from "@/lib/aegis/exchange";
import { habitReward } from "@/lib/aegis/rewards";
import { parseTags } from "@/lib/aegis/tags";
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
  const [name, setName] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("vit");
  const [xpPerCheck, setXpPerCheck] = useState(5);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(0);
  const [coinTouched, setCoinTouched] = useState(false);
  const [dueDate, setDueDate] = useState("");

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
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            Edit Habit
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            aegis.updateHabit(habit.id, {
              name: name.trim(),
              attribute,
              xpPerCheck: Math.max(1, xpPerCheck),
              tags: parseTags(tagsInput),
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
              dueDate: dueDate || undefined,
            });
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-500">
                Attribute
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
              <span className="text-[10px] uppercase tracking-widest text-stone-500">
                XP per check
              </span>
              <input
                type="number"
                min={1}
                value={xpPerCheck}
                onChange={(e) => setXpPerCheck(clampInt(e.target.value, 1, 1000000, 1))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">Tags</span>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-500">
              Coin reward {coinTouched ? "" : "(auto)"}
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
                      {t}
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
                className="w-24 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
              {coinTouched ? (
                <button
                  type="button"
                  onClick={() => setCoinTouched(false)}
                  className="text-[10px] uppercase tracking-widest px-2 border border-dota-border rounded text-stone-400 hover:text-dota-gold"
                  title="Reset to auto (1 bronze per 10 XP)"
                >
                  auto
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
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
