import { createFileRoute } from "@tanstack/react-router";
import { useAegis } from "@/lib/aegis/store";
import { ATTR_META } from "@/lib/aegis/types";
import { TROPHIES, type TrophyCategory } from "@/lib/aegis/trophies";

export const Route = createFileRoute("/_authenticated/trophies")({
  head: () => ({
    meta: [
      { title: "Trophy Wall — AEGIS.OS" },
      { name: "description", content: "Achievements auto-unlock as you level up." },
    ],
  }),
  component: TrophyWall,
});

const CATEGORY_TITLE: Record<TrophyCategory, string> = {
  attr: "Attribute Milestones",
  level: "Hero Level",
  rank: "Rank Promotions",
  quests: "Quest Forging",
  tome: "Library",
  habit: "Habits & Streaks",
  coin: "Coin Hoard",
  goal: "Goals",
  review: "Review Milestones",
};

function TrophyWall() {
  const state = useAegis();
  const unlockedMap = new Map(state.trophies.map((t) => [t.id, t.at]));
  const unlockedCount = state.trophies.length;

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
          <h1 className="font-display text-3xl text-white tracking-wider">Trophy Wall</h1>
          <p className="text-sm text-stone-500 mt-1 italic">
            Earned not given. Milestones unlock automatically.
          </p>
        </div>
        <div className="text-right">
          <div className="font-display text-3xl text-dota-gold">
            {unlockedCount} / {TROPHIES.length}
          </div>
          <p className="text-[10px] uppercase tracking-widest text-stone-500">Unlocked</p>
        </div>
      </header>

      {(Object.keys(groups) as TrophyCategory[]).map((cat) => (
        <section key={cat} className="flex flex-col gap-3">
          <h2 className="font-display text-sm uppercase tracking-widest text-stone-400">
            {CATEGORY_TITLE[cat]}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {groups[cat].map((t) => {
              const at = unlockedMap.get(t.id);
              const unlocked = at !== undefined;
              const attrColor = cat === "attr" ? extractAttrColor(t.id) : "var(--dota-gold)";
              return (
                <div
                  key={t.id}
                  className={`metallic-bevel rounded p-4 flex flex-col gap-2 transition-all ${
                    unlocked
                      ? "bg-dota-panel"
                      : "bg-dota-panel/30 opacity-50 grayscale"
                  }`}
                  style={{
                    boxShadow: unlocked ? `0 0 16px -8px ${attrColor}` : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="font-display text-sm truncate"
                      style={{ color: unlocked ? attrColor : "#78716c" }}
                    >
                      {t.title}
                    </h3>
                    <span className="text-lg">{unlocked ? "🏆" : "🔒"}</span>
                  </div>
                  <p className="text-[11px] text-stone-500">{t.criterion}</p>
                  {unlocked && at ? (
                    <p className="text-[10px] text-stone-600 uppercase tracking-widest">
                      {new Date(at).toLocaleDateString()}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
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
