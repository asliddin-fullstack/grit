import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { aegis, useAegis } from "@/lib/aegis/store";
import type { CoinTier } from "@/lib/aegis/types";
import { COIN_BRONZE } from "@/lib/aegis/exchange";
import { Coin } from "@/components/aegis/Coin";
import { ConfirmDelete } from "@/components/aegis/ConfirmDelete";
import { ShopManageDialog } from "@/components/aegis/ShopManageDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const state = useAegis();
  const [toast, setToast] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<{ id: string; name: string } | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const sortedShop = useMemo(() => {
    const priced = state.shop.map((item) => ({
      item,
      price: item.costAmount * COIN_BRONZE[item.costTier],
    }));
    priced.sort((a, b) => (sortDir === "asc" ? a.price - b.price : b.price - a.price));
    return priced.map((p) => p.item);
  }, [state.shop, sortDir]);

  return (
    <div className="p-4 sm:p-6 lg:p-10 flex flex-col gap-8 max-w-5xl">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl text-white tracking-wider">Shop</h1>
          <p className="text-sm text-stone-400 mt-1 italic">
            The legal right to rest. Earn it. Spend it.
          </p>
        </div>
        <div className="flex gap-4 text-base items-center">
          <Coin tier="gold" size={24} amount={state.coins.gold} />
          <Coin tier="silver" size={24} amount={state.coins.silver} />
          <Coin tier="bronze" size={24} amount={state.coins.bronze} />
          <ShopManageDialog
            onToast={setToast}
            trigger={
              <button
                type="button"
                className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors"
              >
                Manage Shop
              </button>
            }
          />
        </div>
      </header>

      {state.shop.length > 0 ? (
        <div className="flex items-center justify-end gap-3">
          <label className="text-[10px] uppercase tracking-widest text-stone-400">
            Sort by price
          </label>
          <Select value={sortDir} onValueChange={(v) => setSortDir(v as SortDir)}>
            <SelectTrigger className="w-40 uppercase text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc" className="uppercase text-xs">
                Price ↓ High–Low
              </SelectItem>
              <SelectItem value="asc" className="uppercase text-xs">
                Price ↑ Low–High
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {state.shop.length === 0 ? (
          <p className="text-sm text-stone-400 italic col-span-full">
            The shop is bare. Add a reward to begin.
          </p>
        ) : null}
        {sortedShop.map((item) => {
          const affordable = state.coins[item.costTier] >= item.costAmount;
          return (
            <div
              key={item.id}
              className="bg-dota-panel metallic-bevel p-5 rounded flex flex-col gap-3"
            >
              <div className="flex justify-between items-start gap-2">
                <h3 className="font-display text-lg text-white">{item.name}</h3>
                <button
                  onClick={() => setDeletingItem({ id: item.id, name: item.name })}
                  className="aegis-icon-btn aegis-icon-btn-hover aegis-icon-btn-danger !size-7 text-xs shrink-0"
                  aria-label="Remove"
                >
                  ✕
                </button>
              </div>
              {item.description ? (
                <p className="text-xs text-stone-400">{item.description}</p>
              ) : null}
              <div className="mt-auto flex items-center justify-between pt-3 border-t border-dota-border/50">
                <span
                  className={`text-xs px-2 py-1 rounded border uppercase tracking-widest font-bold ${TIER_COLOR[item.costTier]}`}
                >
                  {item.costAmount} {item.costTier}
                </span>
                <button
                  disabled={!affordable}
                  onClick={() => {
                    const r = aegis.buyShopItem(item.id);
                    setToast(r.ok ? `Acquired: ${item.name}` : (r.reason ?? "Failed"));
                  }}
                  className="text-xs uppercase tracking-widest py-1.5 px-3 font-display bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Purchase
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {state.purchases.length > 0 ? (
        <section className="bg-dota-panel/30 border border-dota-border rounded-lg p-6">
          <h2 className="font-display text-sm uppercase tracking-widest text-stone-400 mb-3">
            Purchase Ledger
          </h2>
          <ul className="flex flex-col gap-2">
            {state.purchases.slice(0, 10).map((p) => (
              <li
                key={p.id}
                className="flex justify-between text-xs text-stone-400 border-b border-dota-border/30 pb-2 last:border-0"
              >
                <span>{p.name}</span>
                <span className="text-stone-400">
                  {p.amount} {p.tier} · {new Date(p.at).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDelete
        open={!!deletingItem}
        title="Remove this reward?"
        description={
          deletingItem ? `"${deletingItem.name}" will be removed from the shop.` : undefined
        }
        confirmLabel="Remove"
        onConfirm={() => deletingItem && aegis.deleteShopItem(deletingItem.id)}
        onClose={() => setDeletingItem(null)}
      />

      {toast ? (
        <div className="fixed bottom-6 right-6 bg-dota-panel border border-dota-gold/50 text-dota-gold px-4 py-3 rounded shadow-2xl text-sm font-display uppercase tracking-wider">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
