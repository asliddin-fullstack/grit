import { useState } from "react";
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

  const since = link
    ? new Date(`${link.since}T12:00:00`).toLocaleDateString(dateLocale(lang), {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-stone-300">{t("apps.intro")}</p>

      <section className="rounded-lg border border-grit-border bg-grit-bg/40 p-4 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="size-10 shrink-0 rounded-lg bg-grit-gold/15 border border-grit-gold/40 grid place-items-center text-lg"
          >
            🏋️
          </span>
          <div className="flex-1 min-w-0">
            <h4 className="font-display text-base text-white">{t("apps.lyfta")}</h4>
            <p className="text-xs text-stone-400">{t("apps.lyftaDesc")}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] border ${
              link ? "border-emerald-500/50 text-emerald-400" : "border-grit-border text-stone-400"
            }`}
          >
            {link ? t("apps.connected") : t("apps.notConnected")}
          </span>
        </div>

        {link ? (
          <>
            <p className="text-xs text-stone-300">{t("apps.rule", { date: since })}</p>
            <p className="text-xs text-stone-400">
              {t("apps.stats", { n: link.count })}
              {link.lastSyncAt
                ? ` · ${t("apps.lastSync", {
                    time: new Date(link.lastSyncAt).toLocaleTimeString(dateLocale(lang), {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  })}`
                : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={syncNow}
                disabled={busy !== null}
                className="min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-grit-gold/50 text-grit-gold rounded hover:bg-grit-gold/10 disabled:opacity-50"
              >
                {busy === "sync" ? t("apps.syncing") : t("apps.syncNow")}
              </button>
              <button
                type="button"
                onClick={() => grit.setIntegration("lyfta", null)}
                className="min-h-10 px-4 text-xs uppercase tracking-widest border border-grit-border text-stone-300 rounded hover:text-red-400 hover:border-red-900/60"
              >
                {t("apps.disconnect")}
              </button>
            </div>
          </>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void connect();
            }}
          >
            <p className="text-xs text-stone-300">
              {t("apps.howTo")}{" "}
              <a
                href={LYFTA_API_PAGE}
                target="_blank"
                rel="noopener noreferrer"
                className="text-grit-gold underline underline-offset-2"
              >
                {t("apps.openPage")} ↗
              </a>
            </p>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-stone-300">{t("apps.keyLabel")}</span>
              <div className="flex gap-2">
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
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
            </label>
            <p className="text-[11px] text-stone-500">{t("apps.keyNote")}</p>
          </form>
        )}
      </section>

      <p className="text-xs text-stone-500">{t("apps.more")}</p>
    </div>
  );
}
