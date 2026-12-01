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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TIERS: CoinTier[] = ["gold", "silver", "bronze"];

interface Props {
  trigger: ReactNode;
  onToast: (msg: string) => void;
}

export function ShopManageDialog({ trigger, onToast }: Props) {
  const [open, setOpen] = useState(false);

  // Add reward state
  const [name, setName] = useState("");
  const [tier, setTier] = useState<CoinTier>("silver");
  const [amount, setAmount] = useState(1);
  const [desc, setDesc] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-2xl bg-dota-panel border-dota-border">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-widest text-dota-gold text-sm">
            Manage Shop
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="add" className="mt-2">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="add" className="uppercase tracking-widest text-xs font-display">
              Add Reward
            </TabsTrigger>
            <TabsTrigger
              value="exchange"
              className="uppercase tracking-widest text-xs font-display"
            >
              Coin Exchange
            </TabsTrigger>
          </TabsList>

          <TabsContent value="add" className="pt-4">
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
                onToast(`Added: ${name.trim()}`);
                setName("");
                setDesc("");
                setAmount(1);
              }}
              className="grid grid-cols-1 md:grid-cols-6 gap-3"
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Reward name"
                className="md:col-span-6 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
              <Select value={tier} onValueChange={(v) => setTier(v as CoinTier)}>
                <SelectTrigger className="md:col-span-2 uppercase">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIERS.map((t) => (
                    <SelectItem key={t} value={t} className="uppercase">
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(clampInt(e.target.value, 1, 1000000, 1))}
                className="md:col-span-2 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
                placeholder="Cost"
              />
              <button
                type="submit"
                className="md:col-span-2 text-xs uppercase tracking-widest py-2 font-display bg-dota-gold/10 hover:bg-dota-gold/20 border border-dota-gold/40 text-dota-gold rounded transition-colors"
              >
                + Add
              </button>
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Description (optional)"
                className="md:col-span-6 bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
              />
            </form>
          </TabsContent>

          <TabsContent value="exchange" className="pt-4">
            <p className="text-[11px] text-stone-500 italic mb-4">
              {BRONZE_PER_SILVER} bronze = 1 silver · {SILVER_PER_GOLD} silver = 1 gold ·{" "}
              {BRONZE_PER_GOLD} bronze = 1 gold
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(
                [
                  {
                    from: "bronze",
                    to: "silver",
                    amount: BRONZE_PER_SILVER,
                    fromColor: "text-amber-700",
                    toColor: "text-stone-300",
                    label: `${BRONZE_PER_SILVER} Bronze → 1 Silver`,
                  },
                  {
                    from: "silver",
                    to: "gold",
                    amount: SILVER_PER_GOLD,
                    fromColor: "text-stone-300",
                    toColor: "text-dota-gold",
                    label: `${SILVER_PER_GOLD} Silver → 1 Gold`,
                  },
                  {
                    from: "gold",
                    to: "bronze",
                    amount: 1,
                    fromColor: "text-dota-gold",
                    toColor: "text-amber-700",
                    label: `1 Gold → ${BRONZE_PER_GOLD} Bronze`,
                  },
                ] as const
              ).map((swap) => (
                <button
                  key={`${swap.from}-${swap.to}`}
                  type="button"
                  onClick={() => {
                    const r = aegis.exchange(swap.from, swap.to, swap.amount);
                    if (!r.ok) onToast(r.reason ?? "Exchange failed");
                    else onToast(`Exchanged ${swap.amount} ${swap.from} → ${r.gained} ${swap.to}`);
                  }}
                  className="group flex flex-col gap-1 items-center text-center px-4 py-4 border border-dota-border rounded bg-dota-bg hover:bg-dota-gold/5 hover:border-dota-gold/40 transition-colors"
                >
                  <span className="flex items-center gap-2 text-sm font-display uppercase tracking-widest">
                    <span className={swap.fromColor}>{swap.from}</span>
                    <span className="text-stone-500">→</span>
                    <span className={swap.toColor}>{swap.to}</span>
                  </span>
                  <span className="text-[11px] text-stone-500 group-hover:text-stone-300 transition-colors">
                    {swap.label}
                  </span>
                </button>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
