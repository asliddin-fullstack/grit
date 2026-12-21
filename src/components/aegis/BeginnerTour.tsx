import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ListChecks, ScrollText, Sparkles, Store, Trophy, type LucideIcon } from "lucide-react";
import { aegis, useAegis } from "@/lib/aegis/store";
import { openDialog } from "@/lib/aegis/ui-events";
import { LANGS, type MessageKey } from "@/lib/i18n";
import { chooseLang, useT } from "@/lib/i18n/react";
import { Modal } from "./Modal";

const STEPS: { icon: LucideIcon; title: MessageKey; body: MessageKey }[] = [
  { icon: Sparkles, title: "tour.welcome.title", body: "tour.welcome.body" },
  { icon: ListChecks, title: "tour.habits.title", body: "tour.habits.body" },
  { icon: ScrollText, title: "tour.quests.title", body: "tour.quests.body" },
  { icon: Store, title: "tour.shop.title", body: "tour.shop.body" },
  { icon: Trophy, title: "tour.level.title", body: "tour.level.body" },
];

/**
 * Five short cards for new players, shown until finished or skipped (`settings.tourSeen`).
 * Settings → Profile can show it again. Finishing with no habits opens "Add habit".
 */
export function BeginnerTour() {
  const state = useAegis();
  if (state.settings.tourSeen) return null;
  return <TourCards hasHabits={state.habits.length > 0} />;
}

function TourCards({ hasHabits }: { hasHabits: boolean }) {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const { icon: Icon, title, body } = STEPS[step];

  function close() {
    aegis.setSettings({ tourSeen: true });
  }

  function finish() {
    close();
    if (!hasHabits) {
      navigate({ to: "/habits" });
      openDialog("habit");
    }
  }

  return (
    <Modal
      open
      onClose={close}
      label={t("tour.label")}
      closeOnOverlayClick={false}
      overlayClassName="fixed inset-0 z-[65] bg-black/75 flex items-end sm:items-center justify-center p-3 sm:p-4"
      className="relative w-full max-w-md bg-dota-panel border border-dota-gold/40 rounded-xl shadow-2xl p-6 sm:p-8 flex flex-col gap-5 outline-none animate-in fade-in slide-in-from-bottom-4"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-stone-400 tabular-nums" aria-live="polite">
          {t("tour.step", { n: step + 1, total: STEPS.length })}
        </span>
        <button
          type="button"
          onClick={close}
          className="aegis-touch px-2 text-xs uppercase tracking-widest text-stone-400 hover:text-dota-gold"
        >
          {t("tour.skip")}
        </button>
      </div>

      <div key={step} className="flex flex-col items-center text-center gap-4 animate-in fade-in">
        <div className="size-16 rounded-full grid place-items-center bg-dota-gold/15 border border-dota-gold/40 text-dota-gold">
          <Icon className="size-8" aria-hidden />
        </div>
        <h2 className="font-display text-2xl text-dota-gold tracking-wide">{t(title)}</h2>
        <p className="text-sm leading-relaxed text-stone-300">{t(body)}</p>
        {step === 0 ? (
          <div
            role="radiogroup"
            aria-label={t("lang.choose")}
            className="grid grid-cols-3 gap-2 w-full"
          >
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={lang === l.code}
                lang={l.code}
                onClick={() => chooseLang(l.code)}
                className={`min-h-11 px-2 rounded border text-sm transition-colors ${
                  lang === l.code
                    ? "border-dota-gold bg-dota-gold/15 text-dota-gold"
                    : "border-dota-border text-stone-300 hover:border-dota-gold/40"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex justify-center gap-2">
        {STEPS.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={t("tour.goTo", { n: i + 1 })}
            aria-current={i === step ? "step" : undefined}
            onClick={() => setStep(i)}
            className="aegis-touch grid place-items-center"
          >
            <span
              className={`block h-2 rounded-full transition-all ${
                i === step ? "w-6 bg-dota-gold" : "w-2 bg-stone-600"
              }`}
            />
          </button>
        ))}
      </div>

      <div className="flex gap-3">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            className="flex-1 min-h-11 rounded border border-dota-border text-sm text-stone-300 hover:text-dota-gold hover:border-dota-gold/40"
          >
            {t("tour.back")}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => (last ? finish() : setStep(step + 1))}
          className="flex-[2] min-h-11 rounded bg-dota-gold/20 border border-dota-gold/60 text-dota-gold font-display uppercase tracking-widest text-sm hover:bg-dota-gold/30"
        >
          {last ? t("tour.start") : t("tour.next")}
        </button>
      </div>
    </Modal>
  );
}
