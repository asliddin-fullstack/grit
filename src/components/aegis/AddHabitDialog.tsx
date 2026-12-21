import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { aegis } from "@/lib/aegis/store";
import { ATTRIBUTES, ATTR_META, type Attribute, type CoinTier } from "@/lib/aegis/types";
import { onOpenDialog } from "@/lib/aegis/ui-events";

import { autoCoinReward } from "@/lib/aegis/exchange";
import { parseTags, TAG_SUGGESTIONS, tagStyle } from "@/lib/aegis/tags";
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

export function AddHabitDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t: tr } = useT();
  const [name, setName] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("vit");
  const [xpPerCheck, setXpPerCheck] = useState(5);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(autoCoinReward(5).amount);
  const [coinTouched, setCoinTouched] = useState(false);

  useEffect(() => {
    if (coinTouched) return;
    const auto = autoCoinReward(xpPerCheck);
    setCoinTier(auto.tier);
    setCoinAmount(auto.amount);
  }, [xpPerCheck, coinTouched]);

  useEffect(() => onOpenDialog("habit", () => onOpenChange(true)), [onOpenChange]);

  function reset() {
    setName("");
    setXpPerCheck(5);
    setTagsInput("");
    setCoinTouched(false);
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
            {tr("dlg.addHabit")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            aegis.addHabit({
              name: name.trim(),
              attribute,
              xpPerCheck,
              tags: parseTags(tagsInput),
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
            });
            reset();
            onOpenChange(false);
          }}
          className="flex flex-col gap-3"
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr("dlg.habitPh")}
            className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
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
              value={xpPerCheck}
              onChange={(e) => setXpPerCheck(clampInt(e.target.value, 1, 1000000, 1))}
              placeholder={tr("dlg.xpPerCheckPh")}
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
              className="w-20 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm"
            />
          </div>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder={tr("dlg.tags")}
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

          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
              className="px-3 py-2 text-xs uppercase tracking-widest text-stone-400 hover:text-stone-200"
            >
              {tr("common.cancel")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
            >
              {tr("dlg.add")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
