import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { grit } from "@/lib/grit/store";
import type { Attribute, CoinTier, HabitSchedule } from "@/lib/grit/types";
import { onOpenDialog } from "@/lib/grit/ui-events";
import { autoCoinReward } from "@/lib/grit/exchange";
import { parseTags, TAG_SUGGESTIONS, tagStyle } from "@/lib/grit/tags";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";
import { Coin } from "./Coin";
import { AttributePicker, DialogButtons, Field, INPUT, SchedulePicker } from "./FormBits";

const TIERS: CoinTier[] = ["bronze", "silver", "gold"];
const QUICK_XP = [5, 10, 15, 25];

export function AddHabitDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [attribute, setAttribute] = useState<Attribute>("vit");
  const [xpPerCheck, setXpPerCheck] = useState(5);
  const [tagsInput, setTagsInput] = useState("");
  const [coinTier, setCoinTier] = useState<CoinTier>("bronze");
  const [coinAmount, setCoinAmount] = useState(autoCoinReward(5).amount);
  const [coinTouched, setCoinTouched] = useState(false);
  const [schedule, setSchedule] = useState<HabitSchedule>({ kind: "daily" });

  useEffect(() => {
    if (coinTouched) return;
    const auto = autoCoinReward(xpPerCheck);
    setCoinTier(auto.tier);
    setCoinAmount(auto.amount);
  }, [xpPerCheck, coinTouched]);

  useEffect(() => onOpenDialog("habit", () => onOpenChange(true)), [onOpenChange]);

  function reset() {
    setName("");
    setAttribute("vit");
    setXpPerCheck(5);
    setTagsInput("");
    setCoinTouched(false);
    setSchedule({ kind: "daily" });
  }
  function close() {
    reset();
    onOpenChange(false);
  }
  const tags = parseTags(tagsInput);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="bg-grit-panel border-grit-border sm:max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-grit-gold text-sm">
            {t("dlg.addHabit")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            grit.addHabit({
              name: name.trim(),
              attribute,
              xpPerCheck,
              tags,
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
              schedule: schedule.kind === "daily" ? undefined : schedule,
            });
            close();
          }}
          className="flex flex-col gap-4"
        >
          <input
            autoFocus
            aria-label={t("dlg.habitName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("dlg.habitPh")}
            className={`${INPUT} !min-h-12 !text-base`}
          />

          <AttributePicker label={t("dlg.questAttr")} value={attribute} onChange={setAttribute} />

          <SchedulePicker value={schedule} onChange={setSchedule} />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-300">{t("dlg.perCheck")}</span>
              <span className="flex items-center gap-1.5 text-xs text-grit-gold tabular-nums">
                {t("dlg.xpGain", { xp: xpPerCheck })}
                {coinAmount > 0 ? <Coin tier={coinTier} size={14} amount={coinAmount} /> : null}
              </span>
            </div>
            <div className="flex gap-1.5">
              {QUICK_XP.map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-pressed={xpPerCheck === x}
                  onClick={() => setXpPerCheck(x)}
                  className={`flex-1 min-h-10 rounded border text-xs tabular-nums transition-colors ${
                    xpPerCheck === x
                      ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
                      : "border-grit-border text-stone-400 hover:text-stone-200"
                  }`}
                >
                  {x} XP
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                aria-label={t("dlg.xpPerCheckPh")}
                value={xpPerCheck}
                onChange={(e) => setXpPerCheck(clampInt(e.target.value, 1, 1000000, 1))}
                className={`${INPUT} !w-20 text-center`}
              />
            </div>
          </div>

          <details className="group rounded border border-grit-border/70 open:pb-3">
            <summary className="cursor-pointer select-none list-none px-3 py-2.5 text-xs text-stone-400 hover:text-stone-200 flex items-center justify-between">
              {t("dlg.moreOptions")}
              <span aria-hidden className="transition-transform group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="flex flex-col gap-4 px-3 pt-1">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-300">{t("dlg.reward")}</span>
                  {coinTouched ? (
                    <button
                      type="button"
                      onClick={() => setCoinTouched(false)}
                      className="text-[11px] text-stone-400 underline underline-offset-2 hover:text-grit-gold"
                    >
                      {t("dlg.rewardAuto")}
                    </button>
                  ) : null}
                </div>
                <div className="flex gap-1.5">
                  {TIERS.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      aria-pressed={coinTier === tier}
                      aria-label={t(`coin.${tier}` as MessageKey)}
                      title={t(`coin.${tier}` as MessageKey)}
                      onClick={() => {
                        setCoinTier(tier);
                        setCoinTouched(true);
                      }}
                      className={`flex-1 min-h-10 grid place-items-center rounded border transition-colors ${
                        coinTier === tier
                          ? "border-grit-gold/70 bg-grit-gold/10"
                          : "border-grit-border opacity-60 hover:opacity-100"
                      }`}
                    >
                      <Coin tier={tier} size={18} />
                    </button>
                  ))}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    aria-label={t("dlg.coinReward")}
                    value={coinAmount}
                    onChange={(e) => {
                      setCoinAmount(clampInt(e.target.value, 0, 1000000, 0));
                      setCoinTouched(true);
                    }}
                    className={`${INPUT} !w-20 text-center`}
                  />
                </div>
              </div>

              <Field label={t("dlg.tags")}>
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder={t("dlg.tagsPh")}
                  className={INPUT}
                />
              </Field>
              <div className="-mt-2 flex gap-1 flex-wrap">
                {TAG_SUGGESTIONS.filter((s) => !tags.includes(s)).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTagsInput((cur) => `${cur} ${s}`.trim())}
                    className="text-[11px] uppercase tracking-wider px-2 py-1 rounded border"
                    style={tagStyle(s)}
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>
          </details>

          <DialogButtons
            onCancel={close}
            cancel={t("common.cancel")}
            submit={t("dlg.addHabitBtn")}
            disabled={!name.trim()}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
