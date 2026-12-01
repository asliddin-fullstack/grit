import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAegis } from "@/lib/aegis/store";
import { isImageSrc } from "@/lib/aegis/images";
import { levelProgress, rankForLevel, totalXp } from "@/lib/aegis/leveling";
import { AttributeGrid } from "@/components/aegis/AttributeGrid";
import { GoalsPanel } from "@/components/aegis/GoalsPanel";
import { QuestCard } from "@/components/aegis/QuestCard";
import { RankMedal } from "@/components/aegis/RankMedal";
import { Coin } from "@/components/aegis/Coin";
import { SettingsDialog, SettingsButton } from "@/components/aegis/SettingsDialog";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Hero Dashboard — AEGIS.OS" },
      {
        name: "description",
        content: "View your hero, attributes, goals, and active quests.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const state = useAegis();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const total = totalXp(state.hero);
  const lvl = levelProgress(total);
  const rank = rankForLevel(lvl.level);
  const openQuests = [...state.quests]
    .filter((q) => !q.completedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const activeQuests = openQuests.slice(0, 3);

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-7xl relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 lg:top-10 lg:right-10 z-10">
        <SettingsButton onClick={() => setSettingsOpen(true)} />
      </div>

      <header className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8 pr-14">
        <div className="relative shrink-0">
          <div className="size-24 sm:size-32 rounded-lg overflow-hidden border-2 border-dota-gold/50 shadow-2xl relative z-10 bg-stone-900 grid place-items-center">
            {isImageSrc(state.hero.avatar) ? (
              <img src={state.hero.avatar} alt="avatar" className="size-full object-cover" />
            ) : state.hero.avatar ? (
              <span className="text-6xl">{state.hero.avatar}</span>
            ) : (
              <span className="font-display text-5xl text-dota-gold">
                {state.hero.name.slice(0, 1)}
              </span>
            )}
          </div>
          <div className="absolute -bottom-6 -right-6 z-20">
            <RankMedal level={lvl.level} size={72} />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
            <h2 className="text-2xl sm:text-4xl font-display font-bold text-white tracking-tight break-words">
              {state.hero.name}
            </h2>
            <span className="text-dota-gold/70 text-xs sm:text-sm font-medium uppercase tracking-[0.2em]">
              Level {lvl.level} • {rank.name}
            </span>
          </div>
          <div className="mt-4 max-w-xl">
            <div className="flex flex-wrap justify-between gap-x-3 text-[10px] mb-1 px-1">
              <span className="text-stone-400">EXPERIENCE POINTS</span>
              <span className="text-dota-gold italic tabular-nums">
                {total.toLocaleString()} total • {lvl.into}/{lvl.need} to next
              </span>
            </div>
            <div className="h-3 bg-stone-900 border border-stone-800 p-0.5 rounded-sm">
              <div
                className="h-full bg-linear-to-r from-dota-gold/40 to-dota-gold rounded-xs shadow-[0_0_10px_rgba(194,166,118,0.4)] transition-all"
                style={{ width: `${lvl.pct}%` }}
              />
            </div>
          </div>
          <div className="mt-4 flex gap-4 text-sm items-center">
            <Coin tier="gold" size={22} amount={state.coins.gold} />
            <Coin tier="silver" size={22} amount={state.coins.silver} />
            <Coin tier="bronze" size={22} amount={state.coins.bronze} />
          </div>
        </div>
      </header>

      <AttributeGrid />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex justify-between items-end border-b border-dota-border pb-2">
            <h3 className="font-display text-xl tracking-wider text-white">Quest Log</h3>
            <Link
              to="/quests"
              className="text-xs text-stone-500 hover:text-dota-gold italic transition-colors"
            >
              {openQuests.length} Active — Manage →
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {activeQuests.length === 0 ? (
              <p className="text-sm text-stone-500 italic p-4">
                No active quests. Forge one in the Quest Log.
              </p>
            ) : (
              activeQuests.map((q) => <QuestCard key={q.id} quest={q} />)
            )}
          </div>
        </section>
        <div className="lg:col-span-5">
          <GoalsPanel />
        </div>
      </div>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
