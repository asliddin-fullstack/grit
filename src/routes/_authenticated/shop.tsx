import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CoinPurse } from "@/components/grit/CoinPurse";
import { FREEZE_COST, grit, STARTER_REWARDS, useGrit } from "@/lib/grit/store";
import { MAX_FREEZES } from "@/lib/grit/schedule";
import type { CoinTier } from "@/lib/grit/types";
import { COIN_BRONZE } from "@/lib/grit/exchange";
import { Coin } from "@/components/grit/Coin";
import { ConfirmDelete } from "@/components/grit/ConfirmDelete";
import { ShopManageDialog } from "@/components/grit/ShopManageDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";
import { shortDate } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/shop")({
  head: () => ({
    meta: [
      { title: "Shop — Grit" },
      { name: "description", content: "Spend earned coins on guilt-free rewards." },
    ],
  }),
  component: ShopPage,
});

const TIER_COLOR: Record<CoinTier, string> = {
  gold: "text-yellow-500 border-yellow-500/50 bg-yellow-900/20",
  silver: "text-stone-300 border-stone-400/50 bg-stone-400/10",
  bronze: "text-orange-400 border-orange-700/50 bg-orange-900/20",
};

type SortDir = "asc" | "desc";

function ShopPage() {
  const { t, lang } = useT();
  const state = useGrit();
  const [deletingItem, setDeletingItem] = useState<{ id: string; name: string } | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const sortedShop = useMemo(() => {
    const priced = state.shop.map((item) => ({
      item,
      price: item.costAmount * COIN_BRONZE[item.costTier],
    }));
    priced.sort((a, b) => (sortDir === "asc" ? a.price - b.price : b.price - a.price));
    return priced.map((p) => p.item);
  }, [state.shop, sortDir]);

  const btn =
    "inline-flex items-center min-h-10 px-4 text-xs uppercase tracking-widest font-display rounded border transition-colors";
  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-6 max-w-6xl">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">{t("nav.shop")}</h1>
          <p className="text-sm text-stone-400 mt-1 italic">{t("shop.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CoinPurse coins={state.coins} size={24} />
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <ShopManageDialog
              mode="add"
              onToast={(m) => toast.success(m)}
              trigger={
                <button
                  type="button"
                  className={`${btn} bg-grit-gold/15 hover:bg-grit-gold/25 border-grit-gold/50 text-grit-gold`}
                >
                  {t("shop.newReward")}
                </button>
              }
            />
            <ShopManageDialog
              mode="exchange"
              onToast={(m) => toast(m)}
              trigger={
                <button
                  type="button"
                  className={`${btn} border-grit-border text-stone-300 hover:text-grit-gold hover:border-grit-gold/50`}
                >
                  {t("shop.exchangeBtn")}
                </button>
              }
            />
          </div>
        </div>
      </header>

      <FreezeCard />

      {state.shop.length > 0 ? (
        <div className="flex items-center justify-end gap-3">
          <label className="text-[11px] uppercase tracking-widest text-stone-400">
            {t("shop.sortBy")}
          </label>
          <Select value={sortDir} onValueChange={(v) => setSortDir(v as SortDir)}>
            <SelectTrigger className="w-40 uppercase text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc" className="uppercase text-xs">
                {t("shop.priceDesc")}
              </SelectItem>
              <SelectItem value="asc" className="uppercase text-xs">
                {t("shop.priceAsc")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {state.shop.length === 0 ? (
          <div className="col-span-full flex flex-col items-center gap-3 rounded border border-dashed border-grit-border p-6 text-center">
            <p className="text-sm text-stone-400">{t("shop.empty")}</p>
            <button
              type="button"
              onClick={() =>
                STARTER_REWARDS.forEach((r, i) => {
                  const k = (["meal", "game", "movie"] as const)[i];
                  grit.addShopItem({
                    ...r,
                    name: t(`shop.s.${k}`),
                    description: t(`shop.s.${k}Desc`),
                  });
                })
              }
              className="min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-grit-gold/50 text-grit-gold rounded hover:bg-grit-gold/10"
            >
              {t("shop.starters")}
            </button>
          </div>
        ) : null}
        {sortedShop.map((item) => {
          const affordable = state.coins[item.costTier] >= item.costAmount;
          return (
            <div
              key={item.id}
              className="bg-grit-panel metallic-bevel p-5 rounded flex flex-col gap-3"
            >
              <div className="flex justify-between items-start gap-2">
                <h3 className="font-display text-lg text-white break-words min-w-0">{item.name}</h3>
                <button
                  onClick={() => setDeletingItem({ id: item.id, name: item.name })}
                  className="grit-icon-btn grit-icon-btn-hover grit-icon-btn-danger !size-7 text-xs shrink-0"
                  aria-label={t("shop.remove")}
                >
                  ✕
                </button>
              </div>
              {item.description ? (
                <p className="text-xs text-stone-400">{item.description}</p>
              ) : null}
              <div className="mt-auto flex items-center justify-between pt-3 border-t border-grit-border/50">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border font-bold ${TIER_COLOR[item.costTier]}`}
                >
                  <Coin tier={item.costTier} size={14} />
                  {item.costAmount} {t(`coin.${item.costTier}` as MessageKey)}
                </span>
                <button
                  disabled={!affordable}
                  onClick={() => {
                    const r = grit.buyShopItem(item.id);
                    if (r.ok) toast.success(t("shop.acquired", { name: item.name }));
                    else toast.error(r.reason ?? t("shop.failed"));
                  }}
                  className="text-xs uppercase tracking-widest min-h-9 px-3 font-display bg-grit-gold/10 hover:bg-grit-gold/20 border border-grit-gold/40 text-grit-gold rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  {t("shop.purchase")}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {state.purchases.length > 0 ? <PurchaseHistory /> : null}

      <ConfirmDelete
        open={!!deletingItem}
        title={t("shop.removeTitle")}
        description={deletingItem ? t("shop.removeDesc", { name: deletingItem.name }) : undefined}
        confirmLabel={t("shop.remove")}
        onConfirm={() => deletingItem && grit.deleteShopItem(deletingItem.id)}
        onClose={() => setDeletingItem(null)}
      />
    </div>
  );
}

/** Streak freezes: a built-in item that protects streaks on a missed day. */
function FreezeCard() {
  const { t } = useT();
  const state = useGrit();
  const have = state.streakFreezes ?? 0;
  const full = have >= MAX_FREEZES;
  const affordable = state.coins.silver >= FREEZE_COST;
  return (
    <section
      aria-labelledby="freeze-title"
      className="flex flex-wrap items-center gap-4 rounded border border-sky-400/30 bg-sky-950/20 px-4 py-3"
    >
      <span aria-hidden className="text-3xl leading-none">
        🧊
      </span>
      <div className="flex-1 min-w-48">
        <h2 id="freeze-title" className="font-display text-base text-white tracking-wide">
          {t("freeze.name")}
        </h2>
        <p className="text-xs text-stone-400">{t("freeze.desc")}</p>
      </div>
      <div
        className="flex items-center gap-1"
        aria-label={t("freeze.have", { n: have, max: MAX_FREEZES })}
      >
        {Array.from({ length: MAX_FREEZES }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={`size-3 rounded-sm border ${i < have ? "bg-sky-300/80 border-sky-200" : "border-stone-600"}`}
          />
        ))}
        <span className="ml-1.5 text-xs text-stone-300 tabular-nums">
          {t("freeze.have", { n: have, max: MAX_FREEZES })}
        </span>
      </div>
      <button
        type="button"
        disabled={full || !affordable}
        onClick={() => {
          const r = grit.buyFreeze();
          if (r.ok) toast.success(t("freeze.bought"));
          else toast.error(r.reason ?? t("shop.failed"));
        }}
        className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest min-h-10 px-3 font-display bg-sky-400/10 hover:bg-sky-400/20 border border-sky-300/40 text-sky-200 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {t("freeze.buy")} · <Coin tier="silver" size={14} /> {FREEZE_COST}
      </button>
    </section>
  );
}

const HISTORY_SHOWN = 10;

/** Newest purchases first: what, when, and what it cost. */
function PurchaseHistory() {
  const { t, lang } = useT();
  const { purchases } = useGrit();
  const today = new Date();
  const dayLabel = (at: number) => {
    const d = new Date(at);
    const days = Math.round(
      (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
        86_400_000,
    );
    return days === 0 ? t("shop.today") : days === 1 ? t("shop.yesterday") : shortDate(d, lang);
  };
  const shown = purchases.slice(0, HISTORY_SHOWN);
  const more = purchases.length - shown.length;
  return (
    <section
      aria-labelledby="purchase-history"
      className="rounded-lg border border-grit-border bg-grit-panel/40 overflow-hidden"
    >
      <div className="flex items-baseline justify-between gap-3 px-5 py-3 border-b border-grit-border">
        <h2 id="purchase-history" className="font-display text-base text-white tracking-wide">
          {t("shop.history")}
        </h2>
        <span className="text-xs text-stone-400">
          {t("shop.historyCount", { n: purchases.length })}
        </span>
      </div>
      <ul>
        {shown.map((p) => (
          <li
            key={p.id}
            className="flex items-center gap-3 px-5 py-2.5 border-b border-grit-border/40 last:border-0"
          >
            <Coin tier={p.tier} size={20} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-stone-100 truncate">{p.name}</p>
              <p className="text-[11px] text-stone-400">{dayLabel(p.at)}</p>
            </div>
            <span className="text-sm tabular-nums text-stone-300 shrink-0">
              −{p.amount} {t(`coin.${p.tier}` as MessageKey)}
            </span>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <p className="px-5 py-2 text-[11px] text-stone-500 border-t border-grit-border/40">
          {t("shop.historyMore", { n: more })}
        </p>
      ) : null}
    </section>
  );
}
