import { useMemo, useState } from "react";
import { Starters } from "./FormBits";
import { deleteWithUndo } from "@/lib/grit/undo";
import { clampInt } from "@/lib/num";
import { grit, useGrit } from "@/lib/grit/store";
import type { Goal } from "@/lib/grit/types";
import { GoalEditDialog } from "./GoalEditDialog";
import { DaysLeftBadge } from "./DueBadge";
import { DeadlinePicker } from "./DeadlinePicker";
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { SortableItem, useSortSensors } from "./Sortable";
import { useT } from "@/lib/i18n/react";
import { feedback } from "@/lib/grit/feedback";

/** Step a goal's count with a haptic tick (the count also pops), so a tap is felt on a phone. */
function bump(id: string, delta: number) {
  grit.bumpGoal(id, delta);
  feedback.tap(grit.getState().settings);
}

export function GoalsPanel() {
  const { t } = useT();
  const state = useGrit();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(100);
  const [unit, setUnit] = useState("%");
  const [dueDate, setDueDate] = useState("");
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const sorted = useMemo(
    () => [...state.goals].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [state.goals],
  );
  const sensors = useSortSensors(6);
  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = sorted.map((g) => g.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    grit.reorderGoals(arrayMove(ids, oldIndex, newIndex));
  }

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="bg-grit-panel/50 border border-grit-border p-6 rounded-lg">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-display text-lg text-foreground">{t("goals.title")}</h3>
        <button
          onClick={() => setAdding((a) => !a)}
          aria-label={adding ? t("goals.cancelNew") : t("goals.add")}
          aria-expanded={adding}
          className="size-6 grit-touch rounded border border-grit-gold/50 text-grit-gold flex items-center justify-center hover:bg-grit-gold/10 transition-colors"
        >
          {adding ? "×" : "+"}
        </button>
      </div>

      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            grit.addGoal({
              title: title.trim(),
              current: 0,
              target: clampInt(target, 1, 1000000000, 1),
              unit,
              dueDate: dueDate || undefined,
            });
            setTitle("");
            setTarget(100);
            setUnit("%");
            setDueDate("");
            setAdding(false);
          }}
          className="mb-5 flex flex-col gap-2"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("goals.titlePh")}
            className="bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
            autoFocus
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={target}
              onChange={(e) => setTarget(clampInt(e.target.value, 1, 1000000000, 1))}
              className="flex-1 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
              placeholder={t("goals.target")}
            />
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-20 bg-grit-bg border border-grit-border rounded px-3 py-2 text-sm focus:outline-none focus:border-grit-gold"
              placeholder={t("goals.unitPh")}
            />
          </div>
          <DeadlinePicker value={dueDate} onChange={setDueDate} />
          <button
            type="submit"
            className="text-[11px] uppercase tracking-widest py-2 bg-grit-gold/10 hover:bg-grit-gold/20 border border-grit-gold/40 text-grit-gold rounded"
          >
            {t("goals.create")}
          </button>
        </form>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sorted.map((g) => g.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-7">
            {sorted.length === 0 ? (
              <li className="py-1">
                <Starters
                  hint={t("goals.emptyHint")}
                  items={[
                    { label: t("goals.ex.books"), target: 12, unit: t("goals.ex.booksUnit") },
                    { label: t("goals.ex.run"), target: 100, unit: "km" },
                    { label: t("goals.ex.save"), target: 1000, unit: "$" },
                  ].map((g) => ({
                    label: g.label,
                    onAdd: () =>
                      grit.addGoal({ title: g.label, current: 0, target: g.target, unit: g.unit }),
                  }))}
                />
              </li>
            ) : null}

            {sorted.map((g) => {
              const linkedQuests = state.quests.filter((q) => q.goalId === g.id);
              const linkedDone = linkedQuests.filter((q) => q.completedAt).length;
              const linkedTotal = linkedQuests.length;
              const manualPct = Math.min(100, (g.current / Math.max(1, g.target)) * 100);
              const linkedPct = linkedTotal > 0 ? (linkedDone / linkedTotal) * 100 : 0;
              const pct = Math.max(manualPct, linkedPct);
              const isOpen = expanded.has(g.id);

              return (
                <SortableItem key={g.id} id={g.id}>
                  {({ listeners, attributes, setActivatorNodeRef }) => (
                    <li
                      ref={setActivatorNodeRef}
                      {...attributes}
                      {...listeners}
                      className="touch-none cursor-grab active:cursor-grabbing select-none"
                    >
                      <div className="flex justify-between text-xs mb-2 items-center gap-2">
                        <span className="flex items-center gap-1.5 text-foreground/90 min-w-0">
                          {linkedTotal > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpanded(g.id);
                              }}
                              onPointerDown={(e) => e.stopPropagation()}
                              className="size-4 grid place-items-center text-stone-400 hover:text-grit-gold transition-colors leading-none"
                              aria-label={isOpen ? t("goals.collapse") : t("goals.expand")}
                              title={isOpen ? t("goals.collapse") : t("goals.expand")}
                            >
                              <span
                                className={`inline-block text-[11px] transition-transform ${isOpen ? "rotate-90" : ""}`}
                              >
                                ▸
                              </span>
                            </button>
                          ) : (
                            <span className="size-4" aria-hidden />
                          )}
                          <span className="truncate font-medium">{g.title}</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <DaysLeftBadge dueDate={g.dueDate} />
                          <span className="text-grit-gold tabular-nums text-[11px]">
                            {linkedTotal > 0 ? `${linkedDone}/${linkedTotal} · ` : ""}
                            <span key={g.current} className="inline-block grit-bump">
                              {g.current}
                            </span>
                            /{g.target}
                            {g.unit ? ` ${g.unit}` : ""}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-2"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <div className="h-1.5 bg-black/60 rounded-full overflow-hidden flex-1">
                          <div
                            className="h-full bg-grit-gold/60 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <button
                          onClick={() => bump(g.id, 1)}
                          className="size-6 grit-touch text-xs rounded border border-grit-gold/40 text-grit-gold hover:bg-grit-gold/10"
                          aria-label={t("goals.increment")}
                        >
                          +
                        </button>
                        <button
                          onClick={() => bump(g.id, -1)}
                          className="size-6 grit-touch text-xs rounded border border-stone-700 text-muted-foreground hover:bg-stone-800/40"
                          aria-label={t("goals.decrement")}
                        >
                          −
                        </button>
                        <button
                          onClick={() => setEditingGoal(g)}
                          className="grit-icon-btn grit-icon-btn-hover size-7 text-xs"
                          style={{ width: "1.75rem", height: "1.75rem" }}
                          aria-label={t("goals.editGoal")}
                          title={t("common.edit")}
                        >
                          ✎
                        </button>
                        <button
                          onClick={() => deleteWithUndo("goal", g.id, g.title)}
                          className="grit-icon-btn grit-icon-btn-hover grit-icon-btn-danger size-7 text-xs"
                          style={{ width: "1.75rem", height: "1.75rem" }}
                          aria-label={t("goals.deleteGoal")}
                          title={t("common.delete")}
                        >
                          ✕
                        </button>
                      </div>
                      {linkedTotal > 0 && isOpen ? (
                        <ul
                          className="mt-2 ml-5 text-[11px] text-foreground/70 space-y-0.5 border-l border-grit-border/40 pl-3"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          {linkedQuests.map((q) => (
                            <li key={q.id} className="flex items-center gap-1.5">
                              <span
                                className={
                                  q.completedAt ? "text-emerald-400" : "text-muted-foreground"
                                }
                              >
                                {q.completedAt ? "✓" : "○"}
                              </span>
                              <span
                                className={`truncate ${q.completedAt ? "line-through text-muted-foreground" : ""}`}
                              >
                                {q.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  )}
                </SortableItem>
              );
            })}
          </ul>
        </SortableContext>
      </DndContext>
      <GoalEditDialog
        goal={editingGoal}
        open={!!editingGoal}
        onOpenChange={(o) => !o && setEditingGoal(null)}
      />
    </section>
  );
}
