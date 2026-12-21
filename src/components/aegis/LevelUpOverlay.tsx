import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { onLevelUp } from "@/lib/aegis/store";
import { rankForLevel } from "@/lib/aegis/leveling";
import { useT } from "@/lib/i18n/react";

export function LevelUpOverlay() {
  const { t } = useT();
  // Chained level-ups queue up and show one after another.
  const [queue, setQueue] = useState<Array<{ newLevel: number }>>([]);
  const info = queue[0] ?? null;

  useEffect(() => {
    return onLevelUp(({ newLevel }) => {
      setQueue((q) => [...q, { newLevel }]);
    });
  }, []);

  useEffect(() => {
    if (!info) return;
    const timeoutId = window.setTimeout(() => setQueue((q) => q.slice(1)), 4200);
    return () => window.clearTimeout(timeoutId);
  }, [info]);

  if (!info || typeof document === "undefined") return null;
  const rank = rankForLevel(info.newLevel);

  return createPortal(
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 backdrop-blur-md cursor-pointer animate-fade-in"
      onClick={() => setQueue((q) => q.slice(1))}
    >
      <div className="relative flex flex-col items-center gap-6">
        <div className="relative size-72 flex items-center justify-center animate-scale-in">
          {/* Soft pulsing radial halo */}
          <div
            className="absolute inset-[-30%] rounded-full"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--dota-gold) 35%, transparent) 0%, transparent 70%)",
              animation: "pulse 2.4s ease-in-out infinite",
            }}
          />
          {/* Ping ring */}
          <div className="absolute inset-[-10%] rounded-full bg-dota-gold/15 animate-ping" />
          <div
            className="absolute inset-[-5%] rounded-full border-2 border-dota-gold/40"
            style={{
              boxShadow: "0 0 60px 10px color-mix(in oklab, var(--dota-gold) 45%, transparent)",
            }}
          />
          {/* Outer radiant conic ring */}
          <div
            className="absolute inset-[-45%] rounded-full opacity-80"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0%, var(--dota-gold) 12%, transparent 25%, var(--dota-gold) 50%, transparent 62%, var(--dota-gold) 87%, transparent 100%)",
              filter: "blur(10px)",
              animation: "spin 7s linear infinite",
            }}
          />
          {/* Inner counter-rotating ring */}
          <div
            className="absolute inset-[-20%] rounded-full opacity-60"
            style={{
              background:
                "conic-gradient(from 90deg, transparent 0%, var(--dota-gold) 8%, transparent 18%, var(--dota-gold) 40%, transparent 55%, var(--dota-gold) 75%, transparent 100%)",
              filter: "blur(6px)",
              animation: "spin 14s linear infinite reverse",
            }}
          />
          <img
            src={rank.medal}
            alt={rank.name}
            className="relative z-10 size-64 drop-shadow-[0_0_60px_var(--dota-gold)]"
          />
        </div>
        <div className="text-center relative z-10 animate-fade-in">
          <p className="font-display text-xs uppercase tracking-[0.5em] text-dota-gold/80">
            {t("levelUp.title")}
          </p>
          <h2 className="font-display text-7xl text-dota-gold mt-3 drop-shadow-[0_0_30px_var(--dota-gold)]">
            {info.newLevel}
          </h2>
          <p className="text-base text-foreground mt-2 tracking-wide">{rank.name}</p>
          <p className="text-[10px] uppercase tracking-widest text-dota-gold/70 mt-3">
            {t("levelUp.gold")}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
