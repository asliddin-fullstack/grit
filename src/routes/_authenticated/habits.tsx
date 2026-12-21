import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { aegis, todayKey, useAegis } from "@/lib/aegis/store";
import { ATTR_META, type CoinTier, type Habit } from "@/lib/aegis/types";
import { habitReward } from "@/lib/aegis/rewards";
import { toast } from "sonner";
import { tagStyle } from "@/lib/aegis/tags";
import { Coin } from "@/components/aegis/Coin";
import { HabitEditDialog } from "@/components/aegis/HabitEditDialog";
import { AddHabitDialog } from "@/components/aegis/AddHabitDialog";
import { DueBadge, CreatedBadge } from "@/components/aegis/DueBadge";
import { HabitHeatmap, longestStreak } from "@/components/aegis/HabitHeatmap";
import { useTodayKey } from "@/hooks/use-today";

import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ConfirmDelete } from "@/components/aegis/ConfirmDelete";
import { SortableItem, useSortSensors } from "@/components/aegis/Sortable";
import { RowMenu } from "@/components/aegis/RowMenu";
import { useHabitToggle } from "@/components/aegis/useHabitToggle";
import { useT } from "@/lib/i18n/react";
import { dateLocale } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/habits")({
  head: () => ({
    meta: [
      { title: "Habits — Grit" },
      { name: "description", content: "Daily checklist with streak counter." },
    ],
  }),
  component: HabitsPage,
});

/** Last N day keys ending today (oldest first). */
function lastDays(n: number, today: string): string[] {
  const base = new Date(today + "T00:00:00");
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    out.push(todayKey(d));
  }
  return out;
}

function HabitsPage() {
  const { t, lang } = useT();
  const state = useAegis();
  const [editing, setEditing] = useState<Habit | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const selectedHabit = state.habits.find((h) => h.id === selectedHabitId) ?? null;

  const today = useTodayKey();
  const [selectedDate, setSelectedDate] = useState(today);
  const selectedLog = state.habitLogs[selectedDate] ?? {};
  const week = useMemo(() => lastDays(7, today), [today]);
  const selectedDateLabel = useMemo(
    () =>
      selectedDate === today
        ? t("habits.today")
        : new Date(selectedDate + "T00:00:00").toLocaleDateString(dateLocale(lang), {
            weekday: "short",
            month: "short",
            day: "numeric",
          }),
    [selectedDate, today, t, lang],
  );

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-7xl">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl text-white tracking-wider">{t("nav.habits")}</h1>
          <p className="text-sm text-stone-400 mt-1 italic">{t("habits.subtitle")}</p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="shrink-0 px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded transition-colors"
        >
          {t("habits.add")}
        </button>
      </header>
      <AddHabitDialog open={addOpen} onOpenChange={setAddOpen} />

      <section className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="font-display text-sm uppercase tracking-widest text-stone-400 truncate">
              {selectedDateLabel}
            </h2>
            {selectedDate !== today ? (
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="shrink-0 rounded border border-dota-border px-2 py-1 text-[11px] uppercase tracking-widest text-stone-400 transition-colors hover:border-dota-gold/50 hover:text-dota-gold"
              >
                {t("habits.today")}
              </button>
            ) : null}
          </div>
          <div className="hidden sm:flex items-center gap-[3px] shrink-0 pr-[10.0625rem]">
            {week.map((d) => (
              <span
                key={d}
                className="w-5 text-center text-[11px] uppercase tracking-widest text-stone-500"
              >
                {new Date(d + "T00:00:00").toLocaleDateString(dateLocale(lang), {
                  weekday: "narrow",
                })}
              </span>
            ))}
          </div>
        </div>
        <HabitsList
          onEdit={setEditing}
          selectedDate={selectedDate}
          selectedLog={selectedLog}
          week={week}
          selectedHabitId={selectedHabitId}
          onSelect={(id) => setSelectedHabitId((cur) => (cur === id ? null : id))}
        />
      </section>

      {/* Full-width heatmap */}
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-sm uppercase tracking-widest text-stone-400">
          {t("habits.consistency")}
          {selectedHabit ? (
            <span className="text-dota-gold/80 normal-case tracking-normal">
              {" "}
              · {selectedHabit.name}
            </span>
          ) : null}
        </h2>
        <HabitHeatmap
          habit={selectedHabit}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      </section>

      <HabitEditDialog
        habit={editing}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </div>
  );
}

function HabitsList({
  onEdit,
  selectedDate,
  selectedLog,
  week,
  selectedHabitId,
  onSelect,
}: {
  onEdit: (h: Habit) => void;
  selectedDate: string;
  selectedLog: Record<string, true>;
  week: string[];
  selectedHabitId: string | null;
  onSelect: (id: string) => void;
}) {
  const { t } = useT();
  const state = useAegis();
  const sensors = useSortSensors(5);
  const sorted = useMemo(
    () => [...state.habits].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [state.habits],
  );
  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = sorted.map((h) => h.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    aegis.reorderHabits(arrayMove(ids, oldIndex, newIndex));
  }
  if (sorted.length === 0) {
    return <p className="text-sm text-stone-400 italic">{t("habits.empty")}</p>;
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={sorted.map((h) => h.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-1.5">
          {sorted.map((h) => (
            <SortableItem key={h.id} id={h.id}>
              {({ listeners, attributes, setActivatorNodeRef }) => (
                <div
                  ref={setActivatorNodeRef}
                  {...attributes}
                  {...listeners}
                  aria-label={t("habits.reorder", { name: h.name })}
                  className="touch-none cursor-grab active:cursor-grabbing select-none"
                >
                  <HabitRow
                    habit={h}
                    checked={!!selectedLog[h.id]}
                    selectedDate={selectedDate}
                    week={week}
                    selected={selectedHabitId === h.id}
                    onSelect={() => onSelect(h.id)}
                    onEdit={() => onEdit(h)}
                  />
                </div>
              )}
            </SortableItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function HabitRow({
  habit: h,
  checked,
  selectedDate,
  week,
  selected,
  onSelect,
  onEdit,
}: {
  habit: Habit;
  checked: boolean;
  selectedDate: string;
  week: string[];
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) {
  const meta = ATTR_META[h.attribute];
  const state = useAegis();
  const reward = habitReward(h);
  const best = useMemo(() => longestStreak(h.id, state.habitLogs), [h.id, state.habitLogs]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [popped, setPopped] = useState(0);
  const { t } = useT();

  const toggleHabit = useHabitToggle();
  function toggle() {
    if (toggleHabit(h, selectedDate, checked)) setPopped((n) => n + 1);
  }

  return (
    <div
      role="group"
      aria-label={h.name}
      className={`bg-dota-panel/60 border rounded px-3 py-2 flex items-center gap-3 transition-colors hover:bg-dota-panel/80 ${
        selected
          ? "border-dota-gold ring-1 ring-dota-gold/60"
          : checked
            ? "border-dota-gold/40"
            : "border-dota-border"
      }`}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className={`${popped && checked ? "aegis-pop " : ""}size-7 aegis-touch shrink-0 rounded border-2 flex items-center justify-center text-sm transition-all ${
          checked
            ? "bg-dota-gold/20 border-dota-gold text-dota-gold"
            : "border-stone-600 hover:border-dota-gold/60"
        }`}
        aria-label={checked ? t("habits.uncheck") : t("habits.check")}
      >
        {checked ? "✓" : ""}
      </button>

      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="flex-1 min-w-0 text-left"
      >
        <span className="flex items-baseline gap-2 min-w-0">
          <span
            className={`text-sm line-clamp-2 break-words ${checked ? "text-stone-400 line-through" : "text-white"}`}
          >
            {h.name}
          </span>
          <span className="text-[11px] shrink-0" style={{ color: meta.color }}>
            {meta.label}
          </span>
        </span>
        <span className="text-[11px] text-stone-400 flex items-center gap-2 flex-wrap leading-tight mt-0.5">
          <span>+{h.xpPerCheck} XP</span>
          <Coin tier={reward.tier} size={12} amount={reward.amount} />
          <CreatedBadge createdAt={h.createdAt} />
          <DueBadge dueDate={h.dueDate} />
          {h.tags?.map((t) => (
            <span
              key={t}
              className="text-[11px] uppercase tracking-wider px-1.5 py-px rounded border"
              style={tagStyle(t)}
            >
              {t}
            </span>
          ))}
        </span>
      </button>

      {/* Weekly strip */}
      <div className="hidden sm:flex items-center gap-[3px] shrink-0">
        {week.map((d, i) => {
          const done = !!(state.habitLogs[d] ?? {})[h.id];
          const isToday = i === week.length - 1;
          return (
            <button
              key={d}
              type="button"
              title={t(done ? "habits.dayDone" : "habits.dayMissed", { date: d })}
              onClick={(e) => {
                e.stopPropagation();
                const r = aegis.toggleHabit(h.id, d);
                if (!r.ok && r.reason) toast.error(r.reason);
              }}
              className={`w-5 h-5 rounded-[3px] border transition-colors ${
                done
                  ? "bg-dota-gold/70 border-dota-gold"
                  : "bg-stone-800/60 border-stone-700 hover:border-dota-gold/50"
              } ${isToday ? "ring-1 ring-dota-gold/70 ring-offset-1 ring-offset-dota-panel" : ""}`}
              aria-label={t("habits.toggleDay", { name: h.name, date: d })}
            />
          );
        })}
      </div>

      <div className="text-right shrink-0 w-16">
        <div className="font-display text-base text-orange-400 leading-none tabular-nums">
          🔥 {h.streak}
        </div>
        <p className="text-[11px] uppercase tracking-widest text-stone-400 mt-0.5">
          {t("habits.best", { n: best })}
        </p>
      </div>

      <RowMenu
        label={t("common.moreActions")}
        items={[
          { label: t("common.edit"), onSelect: onEdit },
          { label: t("common.delete"), danger: true, onSelect: () => setConfirmingDelete(true) },
        ]}
      />
      <ConfirmDelete
        open={confirmingDelete}
        title={t("habits.deleteTitle")}
        description={t("habits.deleteDesc", { name: h.name })}
        onConfirm={() => aegis.deleteHabit(h.id)}
        onClose={() => setConfirmingDelete(false)}
      />
    </div>
  );
}
