import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { grit, useGrit } from "@/lib/grit/store";
import {
  ATTRIBUTES,
  ATTR_META,
  type Attribute,
  type CoinTier,
  type Quest,
  type QuestRepeat,
} from "@/lib/grit/types";
import { RepeatPicker } from "./FormBits";
import { autoCoinReward } from "@/lib/grit/exchange";
import { questReward } from "@/lib/grit/rewards";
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

export function QuestEditDialog({
  quest,
  open,
  onOpenChange,
}: {
  quest: Quest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t: tr } = useT();
  const state = useGrit();
  const [title, setTitle] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [minutes, setMinutes] = useState(30);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(0);
  const [coinTouched, setCoinTouched] = useState(false);
  const [goalId, setGoalId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [repeat, setRepeat] = useState<QuestRepeat | undefined>(undefined);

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
    setRepeat(quest.repeat);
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
      <DialogContent className="bg-grit-panel border-grit-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-grit-gold text-sm">
            {tr("dlg.editQuest")}{" "}
            {isCompleted ? <span className="text-stone-400">{tr("dlg.completed")}</span> : null}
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
              repeat,
            };
            if (!isCompleted) {
              patch.attribute = attribute;
              patch.minutes = Math.max(1, minutes);
              patch.tier = coinTier;
              patch.coinReward = { tier: coinTier, amount: Math.max(0, coinAmount) };
            }
            grit.updateQuest(quest.id, patch);
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-stone-400">
              {tr("dlg.title")}
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-widest text-stone-400">
                {tr("dlg.attribute")}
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
              <span className="text-[11px] uppercase tracking-widest text-stone-400">
                {tr("dlg.minutesXp")}
              </span>
              <input
                type="number"
                min={1}
                value={minutes}
                disabled={isCompleted}
                onChange={(e) => setMinutes(clampInt(e.target.value, 1, 1000000, 1))}
                className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold disabled:opacity-50"
              />
            </label>
          </div>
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
                disabled={isCompleted}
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
                disabled={isCompleted}
                onChange={(e) => {
                  setCoinAmount(clampInt(e.target.value, 0, 1000000, 0));
                  setCoinTouched(true);
                }}
                className="w-24 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold disabled:opacity-50"
              />
              {coinTouched && !isCompleted ? (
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
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-stone-400">
              {tr("dlg.linkedGoal")}
            </span>
            <Select
              value={goalId === "" ? "__none__" : goalId}
              onValueChange={(v) => setGoalId(v === "__none__" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={tr("dlg.noGoal")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{tr("dlg.noGoal")}</SelectItem>
                {state.goals.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    ↳ {g.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <DeadlinePicker value={dueDate} onChange={setDueDate} />
          <RepeatPicker value={repeat} onChange={setRepeat} />
          {isCompleted ? (
            <p className="text-[11px] text-stone-400 italic">{tr("dlg.rewardsLocked")}</p>
          ) : null}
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
