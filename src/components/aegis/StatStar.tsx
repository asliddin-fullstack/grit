import { useState } from "react";
import { attrLevel } from "@/lib/aegis/leveling";
import { ATTRIBUTES, ATTR_META, type Hero } from "@/lib/aegis/types";
import { useT } from "@/lib/i18n/react";

const SIZE = 240;
const C = SIZE / 2;
const R = 78;

/** Point on axis i (0 = top, clockwise) at fraction f of the radius. */
function pt(i: number, f: number): [number, number] {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / ATTRIBUTES.length;
  return [C + Math.cos(a) * R * f, C + Math.sin(a) * R * f];
}

const poly = (pts: [number, number][]) =>
  pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * Five-point chart of the hero's attribute levels. One series, so no legend: each point is
 * labelled with its attribute and level, hover or focus shows the XP detail, and a
 * screen-reader list carries the same numbers.
 */
export function StatStar({ hero, className = "" }: { hero: Hero; className?: string }) {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const stats = ATTRIBUTES.map((a) => ({ a, meta: ATTR_META[a], ...attrLevel(hero, a) }));
  // Scale to the strongest attribute, rounded up to a multiple of 5 so rings stay stable.
  const max = Math.max(5, Math.ceil(Math.max(...stats.map((s) => s.level)) / 5) * 5);
  const shape = stats.map((s, i) => pt(i, Math.max(0.06, s.level / max)));
  const tip = hover === null ? null : stats[hover];

  return (
    <figure className={`relative ${className}`} aria-label={t("stats.label")}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-auto overflow-visible" aria-hidden>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon
            key={f}
            points={poly(stats.map((_, i) => pt(i, f)))}
            fill="none"
            stroke="var(--dota-border)"
            strokeWidth={1}
            opacity={f === 1 ? 0.9 : 0.5}
          />
        ))}
        {stats.map((_, i) => {
          const [x, y] = pt(i, 1);
          return (
            <line
              key={i}
              x1={C}
              y1={C}
              x2={x}
              y2={y}
              stroke="var(--dota-border)"
              strokeWidth={1}
              opacity={0.5}
            />
          );
        })}
        <polygon
          points={poly(shape)}
          fill="var(--dota-gold)"
          fillOpacity={0.14}
          stroke="var(--dota-gold)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {stats.map((s, i) => {
          const [x, y] = shape[i];
          const [lx, ly] = pt(i, 1.27);
          const anchor = Math.abs(lx - C) < 4 ? "middle" : lx > C ? "start" : "end";
          return (
            <g key={s.a}>
              <circle
                cx={x}
                cy={y}
                r={hover === i ? 6 : 4.5}
                fill={s.meta.color}
                stroke="var(--dota-panel)"
                strokeWidth={2}
              />
              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="fill-stone-300 text-[11px]"
              >
                <tspan fill={s.meta.color}>● </tspan>
                {s.meta.label} <tspan className="fill-stone-100 font-semibold">{s.level}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
      {/* Hit targets larger than the marks, for hover and keyboard focus. */}
      {stats.map((s, i) => {
        const [x, y] = shape[i];
        return (
          <button
            key={s.a}
            type="button"
            aria-label={t("stats.point", {
              attr: s.meta.full,
              n: s.level,
              into: s.into,
              need: s.need,
            })}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-dota-gold"
            style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
          />
        );
      })}
      {tip ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-full whitespace-nowrap rounded border border-dota-border bg-dota-panel px-2 py-1 text-xs text-stone-200 shadow-lg"
        >
          {t("stats.point", { attr: tip.meta.full, n: tip.level, into: tip.into, need: tip.need })}
        </div>
      ) : null}
    </figure>
  );
}
