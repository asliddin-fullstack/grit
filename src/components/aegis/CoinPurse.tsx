import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { CoinTier } from "@/lib/aegis/types";
import { BRONZE_PER_SILVER, SILVER_PER_GOLD } from "@/lib/aegis/exchange";
import { useT } from "@/lib/i18n/react";
import { Coin } from "./Coin";

/** The hero's coins; tapping them explains where coins come from and what they are worth. */
export function CoinPurse({
  coins,
  size = 22,
}: {
  coins: Record<CoinTier, number>;
  size?: number;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={t("coins.explain")}
        className="flex gap-4 items-center text-sm rounded px-1 -mx-1 py-1 hover:bg-dota-panel/60"
      >
        <Coin tier="gold" size={size} amount={coins.gold} />
        <Coin tier="silver" size={size} amount={coins.silver} />
        <Coin tier="bronze" size={size} amount={coins.bronze} />
        <span className="sr-only">{t("coins.explain")}</span>
        <span
          aria-hidden
          className="grid size-4 place-items-center rounded-full border border-stone-600 text-[10px] text-stone-400"
        >
          ?
        </span>
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[85vw] rounded-md border border-dota-border bg-dota-panel p-3 text-xs text-stone-300 shadow-xl flex flex-col gap-2">
          <p className="font-semibold text-stone-100">{t("coins.explain")}</p>
          <p>{t("coins.earn")}</p>
          <p className="text-stone-400">
            {t("coins.rate", { a: BRONZE_PER_SILVER, b: SILVER_PER_GOLD })}
          </p>
          <Link
            to="/shop"
            className="text-dota-gold hover:underline"
            onClick={() => setOpen(false)}
          >
            {t("coins.spend")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
