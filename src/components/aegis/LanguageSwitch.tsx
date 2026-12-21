import { Globe } from "lucide-react";
import { LANGS } from "@/lib/i18n";
import { chooseLang, useT } from "@/lib/i18n/react";
import { RowMenu } from "./RowMenu";

/** Always-visible language picker (EN / RU / UZ) for the rail and the phone top bar. */
export function LanguageSwitch() {
  const { t, lang } = useT();
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <RowMenu
      label={t("lang.choose")}
      trigger={
        <>
          <Globe className="size-3.5" aria-hidden />
          <span>{current.short}</span>
        </>
      }
      triggerClassName="aegis-touch shrink-0 inline-flex items-center gap-1 h-9 px-2 rounded-full border border-dota-border bg-dota-panel/60 text-[11px] font-mono text-stone-300 hover:text-dota-gold hover:border-dota-gold/50 transition-colors"
      items={LANGS.map((l) => ({
        label: l.label,
        checked: l.code === lang,
        onSelect: () => chooseLang(l.code),
      }))}
    />
  );
}
