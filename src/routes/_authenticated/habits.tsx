import { createFileRoute } from "@tanstack/react-router";
import { Starters } from "@/components/grit/FormBits";
import { Burst } from "@/components/grit/Burst";
import { deleteWithUndo } from "@/lib/grit/undo";
import { scheduleOf, scheduleText } from "@/lib/grit/schedule";
import { useMemo, useState } from "react";
import { grit, todayKey, useGrit } from "@/lib/grit/store";
import { ATTR_META, type CoinTier, type Habit } from "@/lib/grit/types";
import { habitReward } from "@/lib/grit/rewards";
import { toast } from "sonner";
import { tagStyle } from "@/lib/grit/tags";
import { Coin } from "@/components/grit/Coin";
import { HabitEditDialog } from "@/components/grit/HabitEditDialog";
import { AddHabitDialog } from "@/components/grit/AddHabitDialog";
import { DueBadge, CreatedBadge } from "@/components/grit/DueBadge";
import { HabitHeatmap, longestStreak } from "@/components/grit/HabitHeatmap";
import { useTodayKey } from "@/hooks/use-today";

import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { SortableItem, useSortSensors } from "@/components/grit/Sortable";
import { RowMenu } from "@/components/grit/RowMenu";
import { useHabitToggle } from "@/components/grit/useHabitToggle";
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
  const state = useGrit();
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
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-6xl">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl text-white tracking-wider">{t("nav.habits")}</h1>
          <p className="text-sm text-stone-400 mt-1 italic">{t("habits.subtitle")}</p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="shrink-0 px-4 py-2 text-xs uppercase tracking-widest font-display bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded transition-colors"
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
                className="shrink-0 rounded border border-grit-border px-2 py-1 text-[11px] uppercase tracking-widest text-stone-400 transition-colors hover:border-grit-gold/50 hover:text-grit-gold"
              >
                {t("habits.today")}
              </button>
            ) : null}
          </div>
          {/* Same right-hand layout as a habit row (strip, streak, menu, padding), so each
              letter sits exactly over its day square. */}
          <div
            className="hidden sm:flex items-center gap-3 shrink-0 pr-[calc(0.75rem+1px)]"
            aria-hidden
          >
            <div className="flex items-center gap-[3px]">
              {week.map((d) => (
                <span
                  key={d}
                  className="w-5 text-center text-[11px] font-medium uppercase text-stone-400"
                >
                  {new Date(d + "T00:00:00").toLocaleDateString(dateLocale(lang), {
                    weekday: "narrow",
                  })}
                </span>
              ))}
            </div>
            <span className="w-16 shrink-0" />
            <span className="size-8 shrink-0" />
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
            <span className="text-grit-gold/80 normal-case tracking-normal">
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
  const state = useGrit();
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
    grit.reorderHabits(arrayMove(ids, oldIndex, newIndex));
  }
  if (sorted.length === 0) {
    return (
      <Starters
        hint={t("habits.emptyHint")}
        items={(
          [
            ["habits.ex.water", "vit", 5],
            ["habits.ex.read", "int", 10],
            ["habits.ex.walk", "agi", 10],
            ["habits.ex.call", "cha", 5],
          ] as const
        ).map(([key, attribute, xp]) => ({
          label: t(key),
          onAdd: () => grit.addHabit({ name: t(key), attribute, xpPerCheck: xp, tags: [] }),
        }))}
      />
    );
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
  const state = useGrit();
  const reward = habitReward(h);
  const best = useMemo(() => longestStreak(h.id, state.habitLogs), [h.id, state.habitLogs]);
  const [popped, setPopped] = useState(0);
  const { t, lang } = useT();
  const sched = scheduleOf(h);

  const toggleHabit = useHabitToggle();
  function toggle() {
    if (toggleHabit(h, selectedDate, checked)) setPopped((n) => n + 1);
  }

  return (
    <div
      role="group"
      aria-label={h.name}
      className={`bg-grit-panel/60 border rounded px-3 py-2 flex items-center gap-3 transition-colors hover:bg-grit-panel/80 ${
        selected
          ? "border-grit-gold ring-1 ring-grit-gold/60"
          : checked
            ? "border-grit-gold/40"
            : "border-grit-border"
      }`}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className={`${popped && checked ? "grit-pop " : ""}relative size-7 grit-touch shrink-0 rounded border-2 flex items-center justify-center text-sm transition-all ${
          checked
            ? "bg-grit-gold/20 border-grit-gold text-grit-gold"
            : "border-stone-600 hover:border-grit-gold/60"
        }`}
        aria-label={checked ? t("habits.uncheck") : t("habits.check")}
      >
        {checked ? "✓" : ""}
        {popped && checked ? <Burst key={popped} color={meta.color} /> : null}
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
          <span>{scheduleText(h.schedule, t, lang)}</span>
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
                const r = grit.toggleHabit(h.id, d);
                if (!r.ok && r.reason) toast.error(r.reason);
              }}
              className={`w-5 h-5 rounded-[3px] border transition-colors ${
                done
                  ? "bg-grit-gold/70 border-grit-gold"
                  : "bg-stone-800/60 border-stone-700 hover:border-grit-gold/50"
              } ${isToday ? "ring-1 ring-grit-gold/70 ring-offset-1 ring-offset-grit-panel" : ""}`}
              aria-label={t("habits.toggleDay", { name: h.name, date: d })}
            />
          );
        })}
      </div>

      <div className="text-right shrink-0 w-16">
        <div className="font-display text-base text-orange-400 leading-none tabular-nums">
          🔥 {sched.kind === "weekly" ? t("habits.streakWeeks", { n: h.streak }) : h.streak}
        </div>
        <p className="text-[11px] uppercase tracking-widest text-stone-400 mt-0.5">
          {t("habits.best", { n: best })}
        </p>
      </div>

      <RowMenu
        label={t("common.moreActions")}
        items={[
          { label: t("common.edit"), onSelect: onEdit },
          {
            label: t("common.delete"),
            danger: true,
            onSelect: () => deleteWithUndo("habit", h.id, h.name),
          },
        ]}
      />
    </div>
  );
}
