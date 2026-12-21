import { useState, type ReactNode } from "react";
import { clampInt } from "@/lib/num";
import { aegis } from "@/lib/aegis/store";
import type { CoinTier } from "@/lib/aegis/types";
import { BRONZE_PER_GOLD, BRONZE_PER_SILVER, SILVER_PER_GOLD } from "@/lib/aegis/exchange";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";

const TIERS: CoinTier[] = ["gold", "silver", "bronze"];

interface Props {
  trigger: ReactNode;
  onToast: (msg: string) => void;
  /** "add" creates a reward; "exchange" swaps coins between tiers. */
  mode: "add" | "exchange";
}

export function ShopManageDialog({ trigger, onToast, mode }: Props) {
  const { t } = useT();
  const coin = (c: CoinTier) => t(`coin.${c}` as MessageKey);
  const [open, setOpen] = useState(false);

  // Add reward state
  const [name, setName] = useState("");
  const [tier, setTier] = useState<CoinTier>("silver");
  const [amount, setAmount] = useState(1);
  const [desc, setDesc] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            {mode === "add" ? t("shopm.addReward") : t("shopm.exchange")}
          </DialogTitle>
        </DialogHeader>

        {mode === "add" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              aegis.addShopItem({
                name: name.trim(),
                costTier: tier,
                costAmount: Math.max(1, amount),
                description: desc.trim() || undefined,
              });
              onToast(t("shopm.added", { name: name.trim() }));
              setOpen(false);
              setName("");
              setDesc("");
              setAmount(1);
            }}
            className="grid grid-cols-6 gap-3 pt-2"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("shopm.namePh")}
              className="col-span-6 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
            <Select value={tier} onValueChange={(v) => setTier(v as CoinTier)}>
              <SelectTrigger className="col-span-2 uppercase">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIERS.map((c) => (
                  <SelectItem key={c} value={c} className="uppercase">
                    {coin(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(clampInt(e.target.value, 1, 1000000, 1))}
              className="col-span-2 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              placeholder={t("shopm.costPh")}
            />
            <button
              type="submit"
              className="col-span-2 text-xs uppercase tracking-widest py-2 font-display bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors"
            >
              {t("dlg.add")}
            </button>
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={t("shopm.descPh")}
              className="col-span-6 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          </form>
        ) : null}

        {mode === "exchange" ? (
          <div>
            <p className="text-[11px] text-stone-400 italic mb-4">
              {t("shopm.rate", { a: BRONZE_PER_SILVER, from: coin("bronze"), to: coin("silver") })}{" "}
              · {t("shopm.rate", { a: SILVER_PER_GOLD, from: coin("silver"), to: coin("gold") })} ·{" "}
              {t("shopm.rate", { a: BRONZE_PER_GOLD, from: coin("bronze"), to: coin("gold") })}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  {
                    from: "bronze",
                    to: "silver",
                    amount: BRONZE_PER_SILVER,
                    fromColor: "text-amber-700",
                    toColor: "text-stone-300",
                    b: 1,
                  },
                  {
                    from: "silver",
                    to: "gold",
                    amount: SILVER_PER_GOLD,
                    fromColor: "text-stone-300",
                    toColor: "text-dota-gold",
                    b: 1,
                  },
                  {
                    from: "gold",
                    to: "bronze",
                    amount: 1,
                    fromColor: "text-dota-gold",
                    toColor: "text-amber-700",
                    b: BRONZE_PER_GOLD,
                  },
                ] as const
              ).map((swap) => (
                <button
                  key={`${swap.from}-${swap.to}`}
                  type="button"
                  onClick={() => {
                    const r = aegis.exchange(swap.from, swap.to, swap.amount);
                    if (!r.ok) onToast(r.reason ?? t("shopm.exchangeFailed"));
                    else
                      onToast(
                        t("shopm.exchanged", {
                          n: swap.amount,
                          from: coin(swap.from),
                          gained: r.gained,
                          to: coin(swap.to),
                        }),
                      );
                  }}
                  className="group flex flex-col gap-1 items-center text-center px-4 py-4 border border-dota-border rounded bg-dota-bg hover:bg-dota-gold/5 hover:border-dota-gold/40 transition-colors"
                >
                  <span className="flex items-center gap-2 text-sm font-display uppercase tracking-widest">
                    <span className={swap.fromColor}>{coin(swap.from)}</span>
                    <span className="text-stone-400">→</span>
                    <span className={swap.toColor}>{coin(swap.to)}</span>
                  </span>
                  <span className="text-[11px] text-stone-400 group-hover:text-stone-300 transition-colors">
                    {t("shopm.swap", {
                      a: swap.amount,
                      from: coin(swap.from),
                      b: swap.b,
                      to: coin(swap.to),
                    })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
