import bronze from "@/assets/coins/bronze.png";
import silver from "@/assets/coins/silver.png";
import gold from "@/assets/coins/gold.png";
import type { CoinTier } from "@/lib/aegis/types";

const MAP: Record<CoinTier, string> = { bronze, silver, gold };

export function Coin({
  tier,
  size = 18,
  amount,
  className = "",
}: {
  tier: CoinTier;
  size?: number;
  amount?: number;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 align-middle ${className}`}>
      <img
        src={MAP[tier]}
        alt={tier}
        loading="lazy"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
      />
      {amount !== undefined ? (
        <span className="tabular-nums font-display text-stone-200">{amount}</span>
      ) : null}
    </span>
  );
}
