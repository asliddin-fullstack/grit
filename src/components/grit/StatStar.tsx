import { useId, useState, type PointerEvent } from "react";
import { attrLevel } from "@/lib/grit/leveling";
import { ATTRIBUTES, ATTR_META, type Hero } from "@/lib/grit/types";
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

/** Resting tilt, in degrees. The chart leans back like a board on a table. */
const REST = { x: 18, y: -8 };

/**
 * Five-point chart of the hero's attribute levels. One series, so no legend: each point is
 * labelled with its attribute and level, hover or focus shows the XP detail, and a
 * screen-reader list carries the same numbers. It is drawn tilted in 3D with a raised,
 * glowing shape, and leans toward the pointer (not when the user prefers reduced motion).
 */
export function StatStar({ hero, className = "" }: { hero: Hero; className?: string }) {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const stats = ATTRIBUTES.map((a) => ({ a, meta: ATTR_META[a], ...attrLevel(hero, a) }));
  // Scale to the strongest attribute, rounded up to a multiple of 5 so rings stay stable.
  const max = Math.max(5, Math.ceil(Math.max(...stats.map((s) => s.level)) / 5) * 5);
  const shape = stats.map((s, i) => pt(i, Math.max(0.06, s.level / max)));
  const tip = hover === null ? null : stats[hover];
  const id = useId().replace(/:/g, "");
  const [tilt, setTilt] = useState(REST);

  function lean(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width - 0.5;
    const fy = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: REST.x - fy * 22, y: fx * 30 });
  }

  return (
    <div
      className={`[perspective:700px] ${className}`}
      onPointerMove={lean}
      onPointerLeave={() => setTilt(REST)}
    >
      <figure
        className="relative transition-transform duration-300 ease-out [transform-style:preserve-3d]"
        style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
        aria-label={t("stats.label")}
      >
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-auto overflow-visible" aria-hidden>
          <defs>
            <radialGradient id={`${id}-fill`} cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor="var(--grit-gold)" stopOpacity={0.55} />
              <stop offset="100%" stopColor="var(--grit-gold)" stopOpacity={0.12} />
            </radialGradient>
            <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Soft shadow under the board. */}
          <ellipse
            cx={C}
            cy={C + R + 22}
            rx={R * 0.9}
            ry={10}
            fill="black"
            opacity={0.35}
            filter={`url(#${id}-glow)`}
          />
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <polygon
              key={f}
              points={poly(stats.map((_, i) => pt(i, f)))}
              fill="none"
              stroke="var(--grit-border)"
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
                stroke="var(--grit-border)"
                strokeWidth={1}
                opacity={0.5}
              />
            );
          })}
          {/* Stacked copies below the shape give it thickness. */}
          {[5, 4, 3, 2, 1].map((d) => (
            <polygon
              key={d}
              points={poly(shape.map(([x, y]) => [x, y + d * 1.6]))}
              fill="var(--grit-gold)"
              fillOpacity={0.08}
              stroke="var(--grit-gold)"
              strokeOpacity={0.25 - d * 0.03}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}
          <polygon
            points={poly(shape)}
            fill={`url(#${id}-fill)`}
            stroke="var(--grit-gold)"
            strokeWidth={2}
            strokeLinejoin="round"
            filter={`url(#${id}-glow)`}
          />
          {stats.map((s, i) => {
            const [x, y] = shape[i];
            const [lx, ly] = pt(i, 1.3);
            const anchor = Math.abs(lx - C) < 4 ? "middle" : lx > C ? "start" : "end";
            return (
              <g key={s.a}>
                <circle
                  cx={x}
                  cy={y}
                  r={hover === i ? 6 : 4.5}
                  fill={s.meta.color}
                  stroke="var(--grit-panel)"
                  strokeWidth={2}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  className="fill-stone-300 text-[16px]"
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
              className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-grit-gold"
              style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
            />
          );
        })}
        {tip ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-full whitespace-nowrap rounded border border-grit-border bg-grit-panel px-2 py-1 text-xs text-stone-200 shadow-lg"
          >
            {t("stats.point", {
              attr: tip.meta.full,
              n: tip.level,
              into: tip.into,
              need: tip.need,
            })}
          </div>
        ) : null}
      </figure>
    </div>
  );
}
