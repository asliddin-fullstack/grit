import { useEffect, useState } from "react";
import { clampInt } from "@/lib/num";
import { grit, useGrit } from "@/lib/grit/store";
import type { Attribute, CoinTier, QuestRepeat } from "@/lib/grit/types";
import { autoCoinReward } from "@/lib/grit/exchange";
import { parseTags } from "@/lib/grit/tags";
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
import { AttributePicker, DialogButtons, Field, INPUT, RepeatPicker } from "./FormBits";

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
  const [repeat, setRepeat] = useState<QuestRepeat | undefined>(undefined);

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
    setRepeat(undefined);
  }
  function close() {
    reset();
    onOpenChange(false);
  }
  const tags = parseTags(tagsInput);
  // Recently claimed quests, newest first and one per title, to add again in one tap.
  const recent = [...state.quests]
    .filter((q) => q.completedAt)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .filter((q, i, all) => all.findIndex((x) => x.title === q.title) === i)
    .slice(0, 4);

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
              repeat,
            });
            close();
          }}
          className="flex flex-col gap-4"
        >
          <input
            autoFocus
            aria-label={t("dlg.questTitle")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("dlg.questPh")}
            className={`${INPUT} !min-h-12 !text-base`}
          />
          {!title && recent.length > 0 ? (
            <div className="-mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-stone-500">{t("dlg.recent")}</span>
              {recent.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setTitle(q.title);
                    setAttribute(q.attribute);
                    setMinutes(q.minutes);
                    setTagsInput((q.tags ?? []).join(" "));
                    setRepeat(q.repeat);
                  }}
                  className="max-w-[12rem] truncate min-h-8 px-2.5 rounded-full border border-grit-border text-[11px] text-stone-300 hover:border-grit-gold/60 hover:text-grit-gold"
                >
                  ↺ {q.title}
                </button>
              ))}
            </div>
          ) : null}

          <AttributePicker label={t("dlg.questAttr")} value={attribute} onChange={setAttribute} />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-300">{t("dlg.timeLabel")}</span>
              <span className="flex items-center gap-1.5 text-xs text-grit-gold tabular-nums">
                {t("dlg.xpGain", { xp: minutes })}
                {coinAmount > 0 ? <Coin tier={coinTier} size={14} amount={coinAmount} /> : null}
              </span>
            </div>
            <div className="flex gap-1.5">
              {QUICK_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={minutes === m}
                  onClick={() => setMinutes(m)}
                  className={`flex-1 min-h-10 rounded border text-xs tabular-nums transition-colors ${
                    minutes === m
                      ? "border-grit-gold/70 text-grit-gold bg-grit-gold/10"
                      : "border-grit-border text-stone-400 hover:text-stone-200"
                  }`}
                >
                  {m}m
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                aria-label={t("dlg.minutes")}
                value={minutes}
                onChange={(e) => setMinutes(clampInt(e.target.value, 1, 1000000, 1))}
                placeholder={t("dlg.minutes")}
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
              <DeadlinePicker value={dueDate} onChange={setDueDate} />
              <RepeatPicker value={repeat} onChange={setRepeat} />
            </div>
          </details>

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
