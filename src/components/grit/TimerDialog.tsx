import { useEffect, useState } from "react";
import { toast } from "sonner";
import { grit, formatElapsed, useGrit } from "@/lib/grit/store";
import { ATTRIBUTES, ATTR_META, type Attribute, type CoinTier } from "@/lib/grit/types";
import { clampInt } from "@/lib/num";
import { autoCoinReward } from "@/lib/grit/exchange";
import { onOpenDialog } from "@/lib/grit/ui-events";
import { Coin } from "./Coin";
import { Modal } from "./Modal";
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

/** The focus timer, opened from the rail, the phone bars or the command palette. */
export function TimerDialog() {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  useEffect(() => onOpenDialog("timer", () => setOpen(true)), []);
  if (!open) return null;
  return (
    <Modal
      open
      onClose={() => setOpen(false)}
      label={t("timer.title")}
      overlayClassName="fixed inset-0 z-[55] bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto"
      className="relative w-full max-w-md my-8 rounded-lg border-2 border-grit-gold/50 bg-grit-panel shadow-[0_0_40px_-10px_#C2A676] outline-none"
    >
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label={t("common.close")}
        className="absolute right-3 top-3 grit-touch grid place-items-center text-stone-400 hover:text-stone-200"
      >
        ✕
      </button>
      <TimerPanel />
    </Modal>
  );
}

function TimerPanel() {
  const { t } = useT();
  const state = useGrit();
  const [picked, setPicked] = useState<Attribute>("int");
  const [now, setNow] = useState(() => Date.now());
  const [manualAttr, setManualAttr] = useState<Attribute>("str");
  const [manualMinutes, setManualMinutes] = useState(30);
  const [manualCoinTier, setManualCoinTier] = useState<CoinTier>("bronze");
  const [manualCoinAmount, setManualCoinAmount] = useState(autoCoinReward(30).amount);
  const [manualCoinTouched, setManualCoinTouched] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideTier, setOverrideTier] = useState<CoinTier>("bronze");
  const [overrideAmount, setOverrideAmount] = useState(0);

  useEffect(() => {
    if (!state.timer) return;
    // Refresh immediately so a just-started timer never renders against a stale `now`.
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.timer]);

  useEffect(() => {
    if (manualCoinTouched) return;
    const auto = autoCoinReward(manualMinutes);
    setManualCoinTier(auto.tier);
    setManualCoinAmount(auto.amount);
  }, [manualMinutes, manualCoinTouched]);

  // Sync override controls with the active timer's override (if any) on mount/change
  useEffect(() => {
    const o = state.timer?.coinOverride;
    if (o) {
      setOverrideOpen(true);
      setOverrideTier(o.tier);
      setOverrideAmount(o.amount);
    }
  }, [state.timer?.startedAt, state.timer?.coinOverride]);

  const active = state.timer;
  const elapsedMs = active ? Math.max(0, now - active.startedAt) : 0;
  const elapsedMin = Math.floor(elapsedMs / 60000);
  const activeAttr = active ? ATTR_META[active.attribute] : null;
  const autoLive = autoCoinReward(elapsedMin);
  const liveReward = active?.coinOverride ?? autoLive;

  return (
    <div className="p-4 sm:p-5 flex flex-col gap-4">
      <header className="pr-8">
        <h2 className="font-display text-xl text-white tracking-wider">{t("timer.title")}</h2>
        <p className="text-xs text-stone-400 mt-1">{t("timer.subtitle")}</p>
      </header>

      <section
        className="bg-grit-bg/50 border border-grit-border rounded-lg p-4 text-center"
        style={{
          boxShadow: active ? `0 0 60px -20px ${activeAttr!.color}` : undefined,
        }}
      >
        {active ? (
          <>
            <p className="text-xs uppercase tracking-[0.4em] text-stone-400 mb-3">
              {t("timer.tracking")}{" "}
              <span style={{ color: activeAttr!.color }} className="font-bold">
                {activeAttr!.full}
              </span>
            </p>
            <div
              className="font-display text-5xl sm:text-6xl tabular-nums tracking-wider"
              style={{ color: activeAttr!.color, textShadow: `0 0 30px ${activeAttr!.color}` }}
            >
              {formatElapsed(elapsedMs)}
            </div>
            <p className="text-xs text-stone-400 mt-4 flex items-center justify-center gap-2 flex-wrap">
              <span>{t("timer.bankedOnStop", { n: elapsedMin })}</span>
              <span>·</span>
              <Coin tier={liveReward.tier} size={14} amount={liveReward.amount} />
              <span className="text-stone-400">
                {active.coinOverride ? t("timer.override") : t("dlg.auto")}
              </span>
            </p>

            <div className="mt-4 max-w-md mx-auto text-left">
              <button
                type="button"
                onClick={() => setOverrideOpen((o) => !o)}
                className="text-[11px] uppercase tracking-widest text-stone-400 hover:text-grit-gold"
              >
                {overrideOpen ? "▾" : "▸"} {t("timer.overrideReward")}
              </button>
              {overrideOpen ? (
                <div className="mt-2 flex gap-2 items-center">
                  <Select
                    value={overrideTier}
                    onValueChange={(v) => setOverrideTier(v as CoinTier)}
                  >
                    <SelectTrigger className="flex-1 uppercase">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIERS.map((c) => (
                        <SelectItem key={c} value={c} className="uppercase">
                          {t(`coin.${c}` as MessageKey)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <input
                    type="number"
                    min={0}
                    value={overrideAmount}
                    onChange={(e) => setOverrideAmount(clampInt(e.target.value, 0, 9999, 0))}
                    className="w-24 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      grit.setTimerCoinOverride({ tier: overrideTier, amount: overrideAmount })
                    }
                    className="text-[11px] uppercase tracking-widest py-2 px-3 bg-grit-gold/10 hover:bg-grit-gold/20 border border-grit-gold/40 text-grit-gold rounded"
                  >
                    {t("timer.set")}
                  </button>
                  {active.coinOverride ? (
                    <button
                      type="button"
                      onClick={() => grit.setTimerCoinOverride(null)}
                      className="text-[11px] uppercase tracking-widest py-2 px-3 text-stone-400 hover:text-red-400 border border-grit-border rounded"
                    >
                      {t("common.clear")}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex gap-2 justify-center">
              <button
                onClick={() => {
                  const r = grit.stopTimer();
                  if (r)
                    toast.success(
                      t("timer.banked", {
                        xp: r.minutes,
                        attr: ATTR_META[r.attribute].full,
                        coins: r.coins,
                        tier: t(`coin.${r.tier}` as MessageKey),
                      }),
                    );
                }}
                className="px-6 py-3 font-display uppercase tracking-widest text-sm bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded transition-colors"
              >
                {t("timer.stop")}
              </button>
              <button
                onClick={() => grit.cancelTimer()}
                className="px-6 py-3 font-display uppercase tracking-widest text-sm bg-stone-800 hover:bg-stone-700 text-stone-400 rounded transition-colors"
              >
                {t("timer.abandon")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs uppercase tracking-[0.4em] text-stone-400 mb-3">
              {t("timer.ready")}
            </p>
            <div className="grid grid-cols-5 gap-1.5 mb-4">
              {ATTRIBUTES.map((a) => {
                const meta = ATTR_META[a];
                const selected = picked === a;
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setPicked(a)}
                    aria-label={`${meta.label} · ${meta.full}`}
                    aria-pressed={selected}
                    title={meta.full}
                    className="py-2 rounded text-xs uppercase font-display tracking-widest border transition-all"
                    style={{
                      borderColor: selected ? meta.color : "var(--grit-border)",
                      background: selected ? `${meta.color}15` : "transparent",
                      color: selected ? meta.color : "#9ca3af",
                      boxShadow: selected ? `0 0 12px -2px ${meta.color}` : undefined,
                    }}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => {
                setNow(Date.now());
                grit.startTimer(picked);
              }}
              className="w-full py-2.5 font-display uppercase tracking-widest text-sm bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded transition-colors"
            >
              {t("timer.start")}
            </button>
          </>
        )}
      </section>

      <details className="group border border-grit-border rounded-lg">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-2 px-4 py-3 font-display text-xs uppercase tracking-widest text-grit-gold [&::-webkit-details-marker]:hidden">
          {t("timer.manual")}
          <span aria-hidden className="text-stone-400 transition-transform group-open:rotate-90">
            ▸
          </span>
        </summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualMinutes <= 0) return;
            const override = manualCoinTouched
              ? { tier: manualCoinTier, amount: clampInt(manualCoinAmount, 0, 9999, 0) }
              : undefined;
            grit.logManual(manualAttr, manualMinutes, override);
            const earned = override ? override.amount : Math.floor(manualMinutes / 10);
            const tier = override ? override.tier : "bronze";
            toast.success(
              t("timer.logged", {
                xp: manualMinutes,
                attr: ATTR_META[manualAttr].full,
                coins: earned,
                tier: t(`coin.${tier}` as MessageKey),
              }),
            );
            setManualMinutes(30);
            setManualCoinTouched(false);
          }}
          className="grid grid-cols-2 gap-3 items-end px-4 pb-4"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("dlg.attribute")}
            </label>
            <Select value={manualAttr} onValueChange={(v) => setManualAttr(v as Attribute)}>
              <SelectTrigger className="w-full">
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
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("dlg.minutes")}
            </label>
            <input
              type="number"
              min={1}
              value={manualMinutes}
              onChange={(e) => setManualMinutes(clampInt(e.target.value, 0, 100000, 0))}
              className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm w-full focus:outline-none focus:border-grit-gold"
            />
          </div>
          <div className="col-span-2 flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-widest text-stone-400">
              {t("timer.coin")}
              {manualCoinTouched ? "" : t("timer.autoSuffix")}
            </label>
            <div className="flex gap-2">
              <Select
                value={manualCoinTier}
                onValueChange={(v) => {
                  setManualCoinTier(v as CoinTier);
                  setManualCoinTouched(true);
                }}
              >
                <SelectTrigger className="flex-1 uppercase">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIERS.map((c) => (
                    <SelectItem key={c} value={c} className="uppercase">
                      {t(`coin.${c}` as MessageKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                type="number"
                min={0}
                value={manualCoinAmount}
                onChange={(e) => {
                  setManualCoinAmount(clampInt(e.target.value, 0, 9999, 0));
                  setManualCoinTouched(true);
                }}
                className="w-24 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
                title={manualCoinTouched ? "" : t("timer.autoHint")}
              />
            </div>
          </div>
          <button
            type="submit"
            className="col-span-2 py-2.5 text-xs uppercase tracking-widest font-display bg-grit-gold/10 hover:bg-grit-gold/20 border border-grit-gold/40 text-grit-gold rounded transition-colors"
          >
            {t("timer.bank", {
              n: manualCoinAmount,
              tier: t(`coin.${manualCoinTier}` as MessageKey),
              auto: manualCoinTouched ? "" : t("timer.autoSuffix"),
            })}
          </button>
        </form>
      </details>
    </div>
  );
}
