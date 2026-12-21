import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { aegis, useAegis } from "@/lib/aegis/store";
import { QuestCard } from "@/components/aegis/QuestCard";
import { AddQuestDialog } from "@/components/aegis/AddQuestDialog";
import { ViewToggle, useViewMode } from "@/components/aegis/ViewToggle";
import { tagStyle } from "@/lib/aegis/tags";

import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { SortableItem, useSortSensors } from "@/components/aegis/Sortable";
import { useT } from "@/lib/i18n/react";

export const Route = createFileRoute("/_authenticated/quests")({
  head: () => ({
    meta: [
      { title: "Quest Log — Grit" },
      { name: "description", content: "Forge, complete, and manage your quests." },
    ],
  }),
  component: QuestsPage,
});

const FILTER_KEY = "aegis.quests.tagFilter";

function QuestsPage() {
  const { t } = useT();
  const state = useAegis();
  const [view, setView] = useViewMode("aegis.quests.view", "list");
  const [addOpen, setAddOpen] = useState(false);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    state.quests.forEach((q) => q.tags?.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [state.quests]);

  const [activeTags, setActiveTags] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(FILTER_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem(FILTER_KEY, JSON.stringify(activeTags));
  }, [activeTags]);

  // A persisted tag that no quest carries any more must not hide everything.
  const effectiveTags = useMemo(
    () => activeTags.filter((t) => allTags.includes(t)),
    [activeTags, allTags],
  );

  function toggleTag(t: string) {
    setActiveTags(() =>
      effectiveTags.includes(t) ? effectiveTags.filter((x) => x !== t) : [...effectiveTags, t],
    );
  }

  const matchTags = (qTags?: string[]) =>
    effectiveTags.length === 0 || (qTags && effectiveTags.every((t) => qTags.includes(t)));

  const sortedQuests = useMemo(
    () => [...state.quests].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [state.quests],
  );
  const active = sortedQuests.filter((q) => !q.completedAt && matchTags(q.tags));
  const completed = sortedQuests.filter((q) => q.completedAt && matchTags(q.tags));

  const sensors = useSortSensors(5);
  function handleDragEnd(e: DragEndEvent) {
    const { active: a, over } = e;
    if (!over || a.id === over.id) return;
    const ids = active.map((q) => q.id);
    const oldIndex = ids.indexOf(String(a.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(ids, oldIndex, newIndex);
    const fullOrder = [
      ...reordered,
      ...sortedQuests.filter((q) => !ids.includes(q.id)).map((q) => q.id),
    ];
    aegis.reorderQuests(fullOrder);
  }

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-7xl">
      <header className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">{t("nav.quests")}</h1>
          <p className="text-sm text-stone-400 mt-1 italic">{t("quests.subtitle")}</p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded transition-colors"
        >
          {t("quests.add")}
        </button>
      </header>

      <AddQuestDialog open={addOpen} onOpenChange={setAddOpen} />

      <div className="flex flex-col gap-8 min-w-0">
        {allTags.length > 0 ? (
          <section className="flex flex-wrap gap-2 items-center">
            <span className="text-[10px] uppercase tracking-widest text-stone-400">
              {t("quests.filter")}
            </span>
            {allTags.map((t) => {
              const on = effectiveTags.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => toggleTag(t)}
                  className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border transition-opacity"
                  style={{ ...tagStyle(t), opacity: on ? 1 : 0.45 }}
                >
                  {on ? "✓ " : ""}
                  {t}
                </button>
              );
            })}
            {effectiveTags.length > 0 ? (
              <button
                onClick={() => setActiveTags([])}
                className="text-[10px] text-stone-400 underline"
              >
                {t("quests.clear")}
              </button>
            ) : null}
          </section>
        ) : null}

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm uppercase tracking-widest text-stone-400">
              {t("quests.active", { n: active.length })}
            </h2>
            <ViewToggle mode={view} onChange={setView} />
          </div>
          {active.length === 0 ? (
            <p className="text-sm text-stone-400 italic">{t("quests.empty")}</p>
          ) : view === "grid" ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={active.map((q) => q.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 auto-rows-fr">
                  {active.map((q) => (
                    <SortableItem key={q.id} id={q.id}>
                      {({ listeners, attributes, setActivatorNodeRef }) => (
                        <div
                          ref={setActivatorNodeRef}
                          {...attributes}
                          {...listeners}
                          className="touch-none cursor-grab active:cursor-grabbing select-none h-full"
                        >
                          <QuestCard quest={q} variant="grid" />
                        </div>
                      )}
                    </SortableItem>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={active.map((q) => q.id)}
                strategy={verticalListSortingStrategy}
              >
                {active.map((q) => (
                  <SortableItem key={q.id} id={q.id}>
                    {({ listeners, attributes, setActivatorNodeRef }) => (
                      <div
                        ref={setActivatorNodeRef}
                        {...attributes}
                        {...listeners}
                        className="touch-none cursor-grab active:cursor-grabbing select-none"
                      >
                        <QuestCard quest={q} />
                      </div>
                    )}
                  </SortableItem>
                ))}
              </SortableContext>
            </DndContext>
          )}
        </section>

        {completed.length > 0 ? (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-sm uppercase tracking-widest text-stone-400">
              {t("quests.completed", { n: completed.length })}
            </h2>
            {view === "grid" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 auto-rows-fr">
                {completed.slice(0, 10).map((q) => (
                  <div key={q.id} className="h-full">
                    <QuestCard quest={q} variant="grid" />
                  </div>
                ))}
              </div>
            ) : (
              completed.slice(0, 10).map((q) => <QuestCard key={q.id} quest={q} />)
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
