import { createFileRoute } from "@tanstack/react-router";
import { useAegis } from "@/lib/aegis/store";
import { dateLocale, type MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { ATTR_META } from "@/lib/aegis/types";
import { TROPHIES, type TrophyCategory } from "@/lib/aegis/trophies";

export const Route = createFileRoute("/_authenticated/trophies")({
  head: () => ({
    meta: [
      { title: "Trophy Wall — Grit" },
      { name: "description", content: "Achievements auto-unlock as you level up." },
    ],
  }),
  component: TrophyWall,
});

const CATEGORY_TITLE: Record<TrophyCategory, MessageKey> = {
  attr: "trophies.cat.attr",
  level: "trophies.cat.level",
  rank: "trophies.cat.rank",
  quests: "trophies.cat.quests",
  tome: "trophies.cat.tome",
  habit: "trophies.cat.habit",
  coin: "trophies.cat.coin",
  goal: "trophies.cat.goal",
  review: "trophies.cat.review",
};

function TrophyWall() {
  const state = useAegis();
  const unlockedMap = new Map(state.trophies.map((t) => [t.id, t.at]));
  const unlockedCount = state.trophies.length;
  const { t: tr, lang } = useT();

  const groups: Record<TrophyCategory, typeof TROPHIES> = {
    attr: [],
    level: [],
    rank: [],
    quests: [],
    tome: [],
    habit: [],
    coin: [],
    goal: [],
    review: [],
  };
  for (const t of TROPHIES) groups[t.category].push(t);

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-6xl">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">
            {tr("trophies.title")}
          </h1>
          <p className="text-sm text-stone-400 mt-1 italic">{tr("trophies.subtitle")}</p>
        </div>
        <div className="text-right">
          <div className="font-display text-3xl text-dota-gold">
            {unlockedCount} / {TROPHIES.length}
          </div>
          <p className="text-[11px] uppercase tracking-widest text-stone-400">
            {tr("trophies.unlocked")}
          </p>
        </div>
      </header>

      {(Object.keys(groups) as TrophyCategory[]).map((cat) => {
        const all = groups[cat];
        const done = all.filter((t) => unlockedMap.has(t.id)).length;
        // The next trophy to earn on each track (attributes have one track each).
        const track = (id: string) => (cat === "attr" ? id.split("-")[1] : cat);
        const nextLocked = new Set<string>();
        const seenTracks = new Set<string>();
        for (const t of all) {
          if (unlockedMap.has(t.id) || seenTracks.has(track(t.id))) continue;
          seenTracks.add(track(t.id));
          nextLocked.add(t.id);
        }
        const shown = all;
        return (
          <section key={cat} className="flex flex-col gap-3" aria-labelledby={`trophy-${cat}`}>
            <div className="flex items-center gap-3">
              <h2
                id={`trophy-${cat}`}
                className="font-display text-sm uppercase tracking-widest text-stone-300"
              >
                {tr(CATEGORY_TITLE[cat])}
              </h2>
              <span className="text-xs text-dota-gold tabular-nums">
                {done} / {all.length}
              </span>
              <div
                className="h-1 flex-1 max-w-40 bg-stone-800 rounded-full overflow-hidden"
                aria-hidden
              >
                <div
                  className="h-full bg-dota-gold/70"
                  style={{ width: `${(done / all.length) * 100}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {shown.map((t) => {
                const at = unlockedMap.get(t.id);
                const isNext = nextLocked.has(t.id);
                const unlocked = at !== undefined;
                const attrColor = cat === "attr" ? extractAttrColor(t.id) : "var(--dota-gold)";
                return (
                  <div
                    key={t.id}
                    className={`metallic-bevel rounded p-4 flex flex-col gap-2 transition-all ${
                      unlocked
                        ? "bg-dota-panel"
                        : isNext
                          ? "bg-dota-panel/50 border border-dashed border-dota-gold/40"
                          : "bg-dota-panel/30 opacity-60 grayscale"
                    }`}
                    style={{
                      boxShadow: unlocked ? `0 0 16px -8px ${attrColor}` : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className="font-display text-sm line-clamp-2"
                        style={{
                          color: unlocked
                            ? attrColor
                            : isNext
                              ? "var(--color-stone-300)"
                              : "var(--color-stone-400)",
                        }}
                      >
                        {t.title}
                      </h3>
                      <span className="text-lg">{unlocked ? "🏆" : "🔒"}</span>
                    </div>
                    {isNext ? (
                      <p className="text-[11px] uppercase tracking-widest text-dota-gold/80">
                        {tr("trophies.next")}
                      </p>
                    ) : null}
                    <p className="text-[11px] text-stone-400">{t.criterion}</p>
                    {unlocked && at ? (
                      <p className="text-[11px] text-stone-500 uppercase tracking-widest">
                        {new Date(at).toLocaleDateString(dateLocale(lang))}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function extractAttrColor(id: string): string {
  // attr-str-25 → str
  const parts = id.split("-");
  if (parts[0] === "attr" && parts[1] in ATTR_META) {
    return ATTR_META[parts[1] as keyof typeof ATTR_META].color;
  }
  return "var(--dota-gold)";
}
