import { useState } from "react";
import { questReward } from "@/lib/aegis/rewards";
import { ATTR_META, type CoinTier, type Quest } from "@/lib/aegis/types";
import { aegis, useAegis } from "@/lib/aegis/store";
import { tagStyle } from "@/lib/aegis/tags";
import { Coin } from "./Coin";
import { ConfirmDelete } from "./ConfirmDelete";
import { QuestEditDialog } from "./QuestEditDialog";
import { DueBadge, CreatedBadge } from "./DueBadge";
import { RowMenu } from "./RowMenu";
import { useT } from "@/lib/i18n/react";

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
  const { t } = useT();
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
            className={`text-sm font-bold line-clamp-2 break-words ${done ? "line-through text-stone-400" : ""}`}
          >
            {quest.title}
          </h4>
          <p className="text-xs text-stone-400 mt-1 flex items-center gap-2 flex-wrap">
            <span style={{ color: attr.color }} className="font-bold">
              {attr.label}
            </span>
            <span>•</span>
            <span>{t("quest.minutes", { n: quest.minutes })}</span>
            <span className="flex items-center gap-1 text-stone-300">
              • <Coin tier={reward.tier} size={14} amount={reward.amount} />
            </span>
            {linkedGoal ? (
              <span className="text-[11px] uppercase tracking-widest text-dota-gold/70">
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
                  className="text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded border"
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
                title={t("quest.claimTitle")}
              >
                <span aria-hidden>✓</span>
                <span className="text-[11px] uppercase tracking-widest font-display">
                  {t("quest.claim")}
                </span>
              </button>
            ) : null}
            <RowMenu
              label={t("common.moreActions")}
              items={[
                { label: t("common.edit"), onSelect: () => setEditing(true) },
                {
                  label: t("common.delete"),
                  danger: true,
                  onSelect: () => setConfirmingDelete(true),
                },
              ]}
            />
          </div>
        ) : null}
      </div>
      <QuestEditDialog quest={quest} open={editing} onOpenChange={setEditing} />
      <ConfirmDelete
        open={confirmingDelete}
        title={t("quest.deleteTitle")}
        description={t("common.willBeRemoved", { name: quest.title })}
        onConfirm={() => aegis.deleteQuest(quest.id)}
        onClose={() => setConfirmingDelete(false)}
      />
    </>
  );
}
