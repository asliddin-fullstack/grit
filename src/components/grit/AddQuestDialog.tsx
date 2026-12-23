import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { grit, useGrit } from "@/lib/grit/store";
import type { Attribute, CoinTier } from "@/lib/grit/types";
import { autoCoinReward } from "@/lib/grit/exchange";
import { parseTags, TAG_SUGGESTIONS, tagStyle } from "@/lib/grit/tags";
import { onOpenDialog } from "@/lib/grit/ui-events";
import { DeadlinePicker } from "./DeadlinePicker";
import { Coin } from "./Coin";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";
import { AttributePicker, DialogButtons, Field, INPUT } from "./FormBits";

const TIERS: CoinTier[] = ["bronze", "silver", "gold"];
const QUICK_MINUTES = [15, 30, 60, 90];

export function AddQuestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useT();
  const state = useGrit();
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
    setAttribute("int");
    setMinutes(30);
    setTagsInput("");
    setCoinTouched(false);
    setGoalId("");
    setDueDate("");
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
      <DialogContent className="bg-grit-panel border-grit-border sm:max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-grit-gold text-sm">
            {t("dlg.newQuest")}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            grit.addQuest({
              title: title.trim(),
              attribute,
              tier: coinTier,
              minutes,
              tags,
              coinReward: { tier: coinTier, amount: Math.max(0, coinAmount) },
              goalId: goalId || undefined,
              dueDate: dueDate || undefined,
            });
            close();
          }}
          className="flex flex-col gap-4"
        >
          <Field label={t("dlg.questTitle")}>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("dlg.questPh")}
              className={INPUT}
            />
          </Field>

          <AttributePicker label={t("dlg.questAttr")} value={attribute} onChange={setAttribute} />

          <Field label={t("dlg.time")}>
            <div className="flex flex-wrap gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={minutes}
                onChange={(e) => setMinutes(clampInt(e.target.value, 1, 1000000, 1))}
                placeholder={t("dlg.minutes")}
                className={`${INPUT} !w-24`}
              />
              {QUICK_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={minutes === m}
                  onClick={() => setMinutes(m)}
                  className={`min-h-10 px-3 rounded border text-xs tabular-nums transition-colors ${
                    minutes === m
                      ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
                      : "border-grit-border text-stone-400 hover:text-stone-200"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </Field>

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
              ) : (
                <span className="text-[11px] text-stone-500">{t("dlg.rewardAuto")}</span>
              )}
            </div>
            <div className="flex gap-1.5">
              {TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={coinTier === tier}
                  onClick={() => {
                    setCoinTier(tier);
                    setCoinTouched(true);
                  }}
                  className={`flex-1 min-h-10 flex items-center justify-center gap-1.5 rounded border text-xs capitalize transition-colors ${
                    coinTier === tier
                      ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
                      : "border-grit-border text-stone-400 hover:text-stone-200"
                  }`}
                >
                  <Coin tier={tier} size={16} />
                  {t(`coin.${tier}` as MessageKey)}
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
            <div className="flex gap-1 flex-wrap">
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
          </Field>

          <div className="grid sm:grid-cols-2 gap-3">
            {state.goals.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-stone-300">{t("dlg.goal")}</span>
                <Select
                  value={goalId === "" ? "__none__" : goalId}
                  onValueChange={(v) => setGoalId(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="min-h-10">
                    <SelectValue placeholder={t("dlg.noGoal")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("dlg.noGoal")}</SelectItem>
                    {state.goals.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        ↳ {g.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className={state.goals.length > 0 ? "" : "sm:col-span-2"}>
              <DeadlinePicker value={dueDate} onChange={setDueDate} />
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-stone-300 border-t border-grit-border pt-3">
            {t("dlg.summary", { xp: minutes })}
            <Coin tier={coinTier} size={14} amount={Math.max(0, coinAmount)} />
          </p>

          <DialogButtons
            onCancel={close}
            cancel={t("common.cancel")}
            submit={t("dlg.addQuest")}
            disabled={!title.trim()}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
