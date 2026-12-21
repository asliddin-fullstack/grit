import { LANGS } from "@/lib/i18n";
import { chooseLang, useT } from "@/lib/i18n/react";

/** Settings → Language: English, Russian or Uzbek. Applies instantly and syncs with the account. */
export function LanguageSection() {
  const { t, lang } = useT();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-stone-200 font-display uppercase tracking-widest">
          {t("lang.title")}
        </p>
        <p className="text-xs text-stone-400 mt-1">{t("lang.hint")}</p>
      </div>
      <div role="radiogroup" aria-label={t("lang.title")} className="grid gap-2 sm:grid-cols-3">
        {LANGS.map((l) => {
          const on = lang === l.code;
          return (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={on}
              lang={l.code}
              onClick={() => chooseLang(l.code)}
              className={`flex items-center gap-3 px-4 py-3 min-h-12 rounded border text-left transition-colors ${
                on
                  ? "border-dota-gold bg-dota-gold/15 text-dota-gold"
                  : "border-dota-border hover:border-dota-gold/40 text-stone-200"
              }`}
            >
              <span
                className={`grid place-items-center size-8 shrink-0 rounded text-[11px] font-bold tracking-wider border ${
                  on ? "border-dota-gold/60" : "border-dota-border text-stone-400"
                }`}
              >
                {l.short}
              </span>
              <span className="text-sm">{l.label}</span>
              {on ? (
                <span className="ml-auto" aria-hidden>
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
