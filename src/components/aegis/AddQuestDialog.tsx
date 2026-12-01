import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { aegis, useAegis } from "@/lib/aegis/store";
import { ATTRIBUTES, ATTR_META, type Attribute, type CoinTier } from "@/lib/aegis/types";
import { autoCoinReward } from "@/lib/aegis/exchange";
import { parseTags, TAG_SUGGESTIONS, tagStyle } from "@/lib/aegis/tags";
import { onOpenDialog } from "@/lib/aegis/ui-events";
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

export function AddQuestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const state = useAegis();
  const [title, setTitle] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("int");
  const [minutes, setMinutes] = useState(30);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(autoCoinReward(30).amount);
  const [coinTouched, setCoinTouched] = useState(false);
  const [goalId, setGoalId] = useState("");
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (coinTouched) return;
    const auto = autoCoinReward(minutes);
    setCoinTier(auto.tier);
    setCoinAmount(auto.amount);
  }, [minutes, coinTouched]);

  // Listen for global shortcut to open this dialog.
  useEffect(() => onOpenDialog("quest", () => onOpenChange(true)), [onOpenChange]);

  function reset() {
    setTitle("");
    setMinutes(30);
    setTagsInput("");
    setCoinTouched(false);
    setGoalId("");
    setDueDate("");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            Forge New Quest
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            aegis.addQuest({
              title: title.trim(),
              attribute,
              tier: coinTier,
              minutes,
              tags: parseTags(tagsInput),
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
              goalId: goalId || undefined,
              dueDate: dueDate || undefined,
            });
            reset();
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Quest title"
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
          />
          <div className="grid grid-cols-2 gap-3">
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
            <input
              type="number"
              min={1}
              value={minutes}
              onChange={(e) => setMinutes(clampInt(e.target.value, 1, 1000000, 1))}
              placeholder="Minutes"
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
            />
          </div>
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
              className="w-20 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
            />
          </div>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="Tags"
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
          />
          <div className="flex gap-1 flex-wrap">
            {TAG_SUGGESTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setTagsInput((cur) =>
                    cur
                      .split(/[,\s]+/)
                      .map((x) => x.trim())
                      .includes(t)
                      ? cur
                      : `${cur} ${t}`.trim(),
                  )
                }
                className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border"
                style={tagStyle(t)}
              >
                + {t}
              </button>
            ))}
          </div>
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
          <DeadlinePicker value={dueDate} onChange={setDueDate} />

          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
              className="px-3 py-2 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              + Forge
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
