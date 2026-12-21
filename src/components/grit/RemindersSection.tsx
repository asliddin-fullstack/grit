import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  REMINDER_TIMES,
  deviceReminder,
  disableReminder,
  enableReminder,
  pushSupport,
  useInstall,
  type PushSupport,
} from "@/lib/push";
import { useT } from "@/lib/i18n/react";

const btn =
  "min-h-10 px-4 text-xs uppercase tracking-widest font-display rounded border transition-colors disabled:opacity-40";

/** Settings → Reminders: the daily push reminder for this device, and installing the app. */
export function RemindersSection() {
  const { t, lang } = useT();
  const install = useInstall();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [time, setTime] = useState("20:00");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSupport(pushSupport());
    let alive = true;
    deviceReminder()
      .then((r) => {
        if (!alive || !r) return;
        setSaved(r);
        setTime(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  async function turnOn(at: string) {
    setBusy(true);
    const r = await enableReminder(at, lang);
    setBusy(false);
    if (r === "ok") {
      setSaved(at);
      toast.success(t("remind.saved", { time: at }));
    } else if (r === "denied") {
      setSupport("denied");
    } else toast.error(t("remind.error"));
  }

  async function turnOff() {
    setBusy(true);
    await disableReminder().catch(() => {});
    setBusy(false);
    setSaved(null);
    toast(t("remind.disabled"));
  }

  const note =
    support === "unsupported"
      ? t("remind.unsupported")
      : support === "needs-install"
        ? t("remind.needsInstall")
        : support === "denied"
          ? t("remind.denied")
          : null;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h3 className="font-display text-base text-white">{t("remind.title")}</h3>
        <p className="text-sm text-stone-400">{t("remind.desc")}</p>
        {note ? (
          <p className="text-sm text-amber-300/90 border border-amber-500/30 bg-amber-500/10 rounded p-3">
            {note}
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-stone-400">
              {t("remind.time")}
              <select
                value={time}
                disabled={busy}
                onChange={(e) => {
                  setTime(e.target.value);
                  if (saved) void turnOn(e.target.value);
                }}
                className="min-h-10 rounded border border-grit-border bg-grit-bg px-3 text-sm text-stone-100 tabular-nums"
              >
                {REMINDER_TIMES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {saved ? (
              <button
                type="button"
                disabled={busy}
                onClick={turnOff}
                className={`${btn} border-grit-border text-stone-300 hover:text-red-300 hover:border-red-400/50`}
              >
                {t("remind.off")}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || support === null}
                onClick={() => turnOn(time)}
                className={`${btn} border-grit-gold/50 bg-grit-gold/15 text-grit-gold hover:bg-grit-gold/25`}
              >
                {t("remind.on")}
              </button>
            )}
          </div>
        )}
        {saved && !note ? <p className="text-xs text-emerald-400">{t("remind.enabled")}</p> : null}
      </section>

      {install.kind ? (
        <section className="flex flex-col gap-3 border-t border-grit-border pt-5">
          <h3 className="font-display text-base text-white">{t("install.title")}</h3>
          <p className="text-sm text-stone-400">{t("install.desc")}</p>
          {install.kind === "prompt" ? (
            <button
              type="button"
              onClick={install.install}
              className={`${btn} self-start border-grit-gold/50 bg-grit-gold/15 text-grit-gold hover:bg-grit-gold/25`}
            >
              {t("install.button")}
            </button>
          ) : (
            <p className="text-sm text-stone-300">{t("install.ios")}</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
