interface Entry {
  q: string;
  a: string;
}

const SECTIONS: { title: string; items: Entry[] }[] = [
  {
    title: "Getting Started",
    items: [
      {
        q: "What is AEGIS.OS?",
        a: "A personal life-tracker themed like an RPG. You log real-life activity — habits, quests, reading, workouts — and the app turns that effort into XP, levels and coins so long-term progress feels tangible.",
      },
      {
        q: "How do I earn XP and coins?",
        a: "Completing habits, quests, tomes and workouts grants XP to related attributes. Every ~10 XP awards 1 bronze coin. Finishing a book awards a silver coin. You can trade coins in the Secret Shop.",
      },
    ],
  },
  {
    title: "Dashboard",
    items: [
      {
        q: "What is the Long-Term block?",
        a: "Your macro goals. Each goal can group sub-quests so you can see progress against a larger aim. Deadlines are optional — no badge is shown if you haven't set one.",
      },
      {
        q: "How do the sub-quest arrows work?",
        a: "The chevron next to a goal expands or collapses its linked quests. You can also drag any goal row to reorder — the whole row is the drag handle.",
      },
    ],
  },
  {
    title: "Quests & Habits",
    items: [
      {
        q: "Quests vs Habits?",
        a: "Quests are finite tasks with a completion state. Habits are recurring — you check them off each day and build streaks.",
      },
      {
        q: "How do I add one quickly?",
        a: "Use the top-right + button, or the shortcuts: Ctrl/⌘ + Shift + Q (Quest), H (Habit), T (Tome).",
      },
    ],
  },
  {
    title: "Library",
    items: [
      {
        q: "How is XP awarded for reading?",
        a: "By default you get 1 XP per page. When adding or editing a tome you can override this to any value — useful for dense technical books.",
      },
    ],
  },
  {
    title: "Secret Shop",
    items: [
      {
        q: "How do coin exchanges work?",
        a: `12 bronze = 1 silver, 20 silver = 1 gold. Use the three one-click swap buttons in the Exchange tab of the Shop manager.`,
      },
    ],
  },
  {
    title: "Data & Settings",
    items: [
      {
        q: "Where is my data stored?",
        a: "Everything is saved to your account in the cloud, so it follows you across devices. Use the Data Vault to export or import a JSON backup — habits, quests and settings are all included.",
      },
      {
        q: "Can I change the language?",
        a: "Yes — the Language section in Settings uses Google Translate to translate the interface live. No translations are stored inside the app itself.",
      },
    ],
  },
];

export function FaqSection() {
  return (
    <div className="flex flex-col gap-6">
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h4 className="font-display text-xs uppercase tracking-widest text-dota-gold">
            {s.title}
          </h4>
          <div className="flex flex-col gap-1.5">
            {s.items.map((it) => (
              <details
                key={it.q}
                className="group border border-dota-border rounded bg-dota-bg/40 open:bg-dota-bg/60"
              >
                <summary className="cursor-pointer list-none px-3 py-2 text-sm text-stone-200 flex items-center justify-between gap-3">
                  <span>{it.q}</span>
                  <span className="text-stone-500 text-xs transition-transform group-open:rotate-90">
                    ▸
                  </span>
                </summary>
                <p className="px-3 pb-3 pt-0 text-[13px] leading-relaxed text-stone-400">
                  {it.a}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
