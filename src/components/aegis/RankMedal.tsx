import { rankForLevel, rankTier } from "@/lib/aegis/leveling";

export function RankMedal({ level, size = 64 }: { level: number; size?: number }) {
  const rank = rankForLevel(level);
  const tier = rankTier(level);
  return (
    <div className="relative flex flex-col items-center" style={{ width: size }}>
      <img
        src={rank.medal}
        alt={`${rank.name} rank medal`}
        width={size}
        height={size}
        loading="lazy"
        style={{ width: size, height: size, filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.6))" }}
      />
      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-px">
        {Array.from({ length: 5 }).map((_, i) => (
          <span
            key={i}
            className="block size-1 rounded-full"
            style={{
              background: i < tier ? "var(--dota-gold)" : "rgba(255,255,255,0.1)",
              boxShadow: i < tier ? "0 0 4px var(--dota-gold)" : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
}
