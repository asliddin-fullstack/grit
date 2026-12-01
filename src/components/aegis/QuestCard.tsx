import { useState } from "react";
import { questReward } from "@/lib/aegis/rewards";
import { ATTR_META, type CoinTier, type Quest } from "@/lib/aegis/types";
import { aegis, useAegis } from "@/lib/aegis/store";
import { tagStyle } from "@/lib/aegis/tags";
import { Coin } from "./Coin";
import { ConfirmDelete } from "./ConfirmDelete";
import { QuestEditDialog } from "./QuestEditDialog";
import { DueBadge, CreatedBadge } from "./DueBadge";

const TIER_RING: Record<CoinTier, string> = {
  gold: "border-yellow-500",
  silver: "border-stone-400",
  bronze: "border-orange-700",
};

const TIER_BAR: Record<CoinTier, string> = {
  gold: "from-yellow-900/30 to-transparent",
  silver: "from-stone-400/15 to-transparent",
  bronze: "from-orange-900/30 to-transparent",
};

export function QuestCard({
  quest,
  compact = false,
  variant = "list",
}: {
  quest: Quest;
  compact?: boolean;
  variant?: "list" | "grid";
}) {
  const state = useAegis();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const attr = ATTR_META[quest.attribute];
  const done = !!quest.completedAt;
  const linkedGoal = quest.goalId ? state.goals.find((g) => g.id === quest.goalId) : undefined;
  const reward = questReward(quest);
  const isGrid = variant === "grid";

  return (
    <>
      <div
        className={`bg-linear-to-r ${TIER_BAR[quest.tier]} border-l-4 ${TIER_RING[quest.tier]} p-4 metallic-bevel ${
          isGrid
            ? "flex flex-col gap-3 h-full min-h-full"
            : "flex justify-between items-center gap-4"
        } ${done ? "opacity-50" : ""}`}
      >
        <div className={`min-w-0 flex-1 ${isGrid ? "flex flex-col gap-2" : ""}`}>
          <h4
            className={`text-sm font-bold ${isGrid ? "line-clamp-2" : "truncate"} ${done ? "line-through text-stone-400" : ""}`}
          >
            {quest.title}
          </h4>
          <p className="text-xs text-stone-400 mt-1 flex items-center gap-2 flex-wrap">
            <span style={{ color: attr.color }} className="font-bold">
              {attr.label}
            </span>
            <span>•</span>
            <span>
              {quest.minutes}m · {quest.minutes} XP
            </span>
            <span className="flex items-center gap-1 text-stone-300">
              • <Coin tier={reward.tier} size={14} amount={reward.amount} />
            </span>
            {linkedGoal ? (
              <span className="text-[10px] uppercase tracking-widest text-dota-gold/70">
                → {linkedGoal.title}
              </span>
            ) : null}
            <CreatedBadge createdAt={quest.createdAt} />
            <DueBadge dueDate={quest.dueDate} />
          </p>
          {quest.tags && quest.tags.length > 0 ? (
            <div className="flex gap-1 mt-2 flex-wrap">
              {quest.tags.map((t) => (
                <span
                  key={t}
                  className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border"
                  style={tagStyle(t)}
                >
                  {t}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        {!compact ? (
          <div
            className={`flex items-center gap-2 shrink-0 ${isGrid ? "justify-end mt-auto pt-2" : ""}`}
          >
            {!done ? (
              <button
                onClick={() => aegis.completeQuest(quest.id)}
                className="aegis-icon-btn aegis-icon-btn-hover aegis-icon-btn-gold gap-1.5 px-3"
                style={{ width: "auto" }}
                title="Claim quest"
              >
                <span aria-hidden>✓</span>
                <span className="text-[10px] uppercase tracking-widest font-display">Claim</span>
              </button>
            ) : null}
            <button
              onClick={() => setEditing(true)}
              className="aegis-icon-btn aegis-icon-btn-hover"
              aria-label="Edit quest"
              title="Edit"
            >
              ✎
            </button>
            <button
              onClick={() => setConfirmingDelete(true)}
              className="aegis-icon-btn aegis-icon-btn-hover aegis-icon-btn-danger"
              aria-label="Delete quest"
              title="Delete"
            >
              ✕
            </button>
          </div>
        ) : null}
      </div>
      <QuestEditDialog quest={quest} open={editing} onOpenChange={setEditing} />
      <ConfirmDelete
        open={confirmingDelete}
        title="Delete this quest?"
        description={`"${quest.title}" will be removed.`}
        onConfirm={() => aegis.deleteQuest(quest.id)}
        onClose={() => setConfirmingDelete(false)}
      />
    </>
  );
}
