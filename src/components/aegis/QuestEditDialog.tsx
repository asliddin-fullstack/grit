import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { aegis, useAegis } from "@/lib/aegis/store";
import {
  ATTRIBUTES,
  ATTR_META,
  type Attribute,
  type CoinTier,
  type Quest,
} from "@/lib/aegis/types";
import { autoCoinReward } from "@/lib/aegis/exchange";
import { questReward } from "@/lib/aegis/rewards";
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

export function QuestEditDialog({
  quest,
  open,
  onOpenChange,
}: {
  quest: Quest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const state = useAegis();
  const [title, setTitle] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [minutes, setMinutes] = useState(30);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(0);
  const [coinTouched, setCoinTouched] = useState(false);
  const [goalId, setGoalId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const isCompleted = !!quest?.completedAt;

  useEffect(() => {
    if (!quest) return;
    setTitle(quest.title);
    setAttribute(quest.attribute);
    setMinutes(quest.minutes);
    setTagsInput((quest.tags ?? []).join(" "));
    const reward = questReward(quest);
    setCoinTier(reward.tier);
    setCoinAmount(reward.amount);
    setCoinTouched(true);
    setGoalId(quest.goalId ?? "");
    setDueDate(quest.dueDate ?? "");
  }, [quest, open]);

  useEffect(() => {
    if (coinTouched) return;
    const auto = autoCoinReward(minutes);
    setCoinTier(auto.tier);
    setCoinAmount(auto.amount);
  }, [minutes, coinTouched]);

  if (!quest) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            Edit Quest {isCompleted ? <span className="text-stone-400">(completed)</span> : null}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const patch: Partial<Quest> = {
              title: title.trim(),
              tags: parseTags(tagsInput),
              goalId: goalId || undefined,
              dueDate: dueDate || undefined,
            };
            if (!isCompleted) {
              patch.attribute = attribute;
              patch.minutes = Math.max(1, minutes);
              patch.tier = coinTier;
              patch.coinReward = { tier: coinTier, amount: Math.max(0, coinAmount) };
            }
            aegis.updateQuest(quest.id, patch);
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                Attribute
              </span>
              <Select
                value={attribute}
                onValueChange={(v) => setAttribute(v as Attribute)}
                disabled={isCompleted}
              >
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
              <span className="text-[10px] uppercase tracking-widest text-stone-400">
                Minutes (= XP)
              </span>
              <input
                type="number"
                min={1}
                value={minutes}
                disabled={isCompleted}
                onChange={(e) => setMinutes(clampInt(e.target.value, 1, 1000000, 1))}
                className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold disabled:opacity-50"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">Tags</span>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              Coin reward {coinTouched ? "" : "(auto)"}
            </span>
            <div className="flex gap-2">
              <Select
                value={coinTier}
                onValueChange={(v) => {
                  setCoinTier(v as CoinTier);
                  setCoinTouched(true);
                }}
                disabled={isCompleted}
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
                disabled={isCompleted}
                onChange={(e) => {
                  setCoinAmount(clampInt(e.target.value, 0, 1000000, 0));
                  setCoinTouched(true);
                }}
                className="w-24 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold disabled:opacity-50"
              />
              {coinTouched && !isCompleted ? (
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
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              Linked goal
            </span>
            <Select
              value={goalId === "" ? "__none__" : goalId}
              onValueChange={(v) => setGoalId(v === "__none__" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="No linked goal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No linked goal</SelectItem>
                {state.goals.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    ↳ {g.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <DeadlinePicker value={dueDate} onChange={setDueDate} />
          {isCompleted ? (
            <p className="text-[10px] text-stone-400 italic">
              XP and coin rewards are locked — this quest was already claimed.
            </p>
          ) : null}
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
