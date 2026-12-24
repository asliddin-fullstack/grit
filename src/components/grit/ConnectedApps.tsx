import { useState } from "react";
import { Dumbbell, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { grit, useGrit } from "@/lib/grit/store";
import { syncIntegrations, testKey } from "@/lib/integrations/sync";
import { useT } from "@/lib/i18n/react";
import { dateLocale, type MessageKey } from "@/lib/i18n";
import { INPUT } from "./FormBits";

const LYFTA_API_PAGE = "https://my.lyfta.app/community/api";

/** Settings tab: connect fitness apps whose workouts turn into Strength XP. */
export function ConnectedApps() {
  const { t, lang } = useT();
  const link = useGrit().settings.integrations?.lyfta;
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<"connect" | "sync" | null>(null);

  async function connect() {
    const k = key.trim();
    if (!k) return;
    setBusy("connect");
    const res = await testKey("lyfta", k);
    setBusy(null);
    if (!res.ok) {
      toast.error(t(`apps.err.${res.error}` as MessageKey));
      return;
    }
    grit.setIntegration("lyfta", {
      key: k,
      connectedAt: Date.now(),
      // Count workouts from today on: connecting doesn't pay out years of history at once.
      since: new Date().toISOString().slice(0, 10),
      imported: [],
      count: 0,
    });
    setKey("");
    toast.success(t("apps.connectedToast"));
    void syncIntegrations();
  }

  async function syncNow() {
    setBusy("sync");
    await syncIntegrations({ announce: true });
    setBusy(null);
  }

  const lastSync = link?.lastSyncAt
    ? new Date(link.lastSyncAt).toLocaleTimeString(dateLocale(lang), {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <section className="rounded-lg border border-grit-border bg-grit-bg/40 p-4 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="size-11 shrink-0 rounded-xl bg-gradient-to-br from-grit-gold/25 to-grit-gold/5 border border-grit-gold/40 grid place-items-center text-grit-gold"
        >
          <Dumbbell className="size-5" />
        </span>
        <div className="flex-1 min-w-0">
          <h4 className="font-display text-base text-white leading-tight">{t("apps.lyfta")}</h4>
          {link ? (
            <p className="flex items-center gap-1.5 text-xs text-stone-400 truncate">
              <span aria-hidden className="size-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="sr-only">{t("apps.connected")}. </span>
              {t("apps.auto")} · {t("apps.stats", { n: link.count })}
              {lastSync ? ` · ${lastSync}` : ""}
            </p>
          ) : (
            <p className="text-xs text-stone-400">
              {t("apps.lyftaDesc")} · {t("apps.notConnected")}
            </p>
          )}
        </div>
        {link ? (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={syncNow}
              disabled={busy !== null}
              aria-label={t("apps.syncNow")}
              title={t("apps.syncNow")}
              className="size-9 grid place-items-center rounded text-stone-400 hover:text-grit-gold hover:bg-grit-gold/10 disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${busy === "sync" ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => grit.setIntegration("lyfta", null)}
              className="h-9 px-2.5 text-xs text-stone-400 rounded hover:text-red-400 hover:bg-red-950/30"
            >
              {t("apps.disconnect")}
            </button>
          </div>
        ) : null}
      </div>

      {link ? (
        <p className="text-xs text-grit-gold/90">{t("apps.perWorkout")}</p>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void connect();
          }}
        >
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label={t("apps.keyLabel")}
              placeholder={t("apps.keyPh")}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className={INPUT}
            />
            <button
              type="submit"
              disabled={!key.trim() || busy !== null}
              className="shrink-0 min-h-10 px-4 text-xs uppercase tracking-widest font-display bg-grit-gold/15 border border-grit-gold/50 text-grit-gold rounded hover:bg-grit-gold/25 disabled:opacity-40"
            >
              {busy === "connect" ? t("apps.checking") : t("apps.connect")}
            </button>
          </div>
          <a
            href={LYFTA_API_PAGE}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start text-xs text-stone-400 hover:text-grit-gold underline underline-offset-2"
          >
            {t("apps.getKey")} ↗
          </a>
        </form>
      )}
    </section>
  );
}
