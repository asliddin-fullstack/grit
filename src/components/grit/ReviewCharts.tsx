// Charts for the weekly review and the dashboard's week card. Plain SVG + CSS, no chart library.
import { useId, useState, type ReactNode } from "react";
import { ATTRIBUTES, ATTR_META, type Attribute } from "@/lib/grit/types";

/** A progress ring with a gold gradient arc. `value` is 0..1 (null draws only the track). */
export function Ring({
  value,
  size = 132,
  stroke = 10,
  dim = false,
  children,
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  /** Quieter colours, for days that haven't happened yet. */
  dim?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
        aria-hidden
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--grit-gold)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--grit-gold)" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className={dim ? "text-stone-800/60" : "text-stone-800"}
        />
        {v > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id}g)`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700"
            style={{
              filter: size > 60 ? "drop-shadow(0 0 6px var(--grit-gold))" : undefined,
              opacity: dim ? 0.5 : 1,
            }}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}

/** Rounds a chart maximum up to a tidy number (10, 20, 25, 50, 100…). */
function niceMax(n: number) {
  if (n <= 10) return 10;
  const mag = 10 ** Math.floor(Math.log10(n));
  for (const step of [1, 2, 2.5, 5, 10]) if (n <= step * mag) return step * mag;
  return 10 * mag;
}

/**
 * The five attributes as a radar: this week filled in gold, last week as a dashed outline.
 * Hovering (or focusing) a corner shows its numbers.
 */
export function AttrRadar({
  now,
  prev,
  tip,
}: {
  now: Record<Attribute, number>;
  prev: Record<Attribute, number>;
  tip: (a: Attribute) => string;
}) {
  const id = useId();
  const [hover, setHover] = useState<Attribute | null>(null);
  const W = 320;
  const H = 290;
  const cx = W / 2;
  const cy = H / 2 + 8;
  const R = 102;
  // No axis numbers on a radar, so scale to the largest value (plus room) rather than a round one.
  const max = Math.max(1, ...ATTRIBUTES.map((a) => Math.max(now[a], prev[a]))) * 1.08;
  const angle = (i: number) => (-90 + i * 72) * (Math.PI / 180);
  const pt = (i: number, f: number) =>
    [cx + Math.cos(angle(i)) * R * f, cy + Math.sin(angle(i)) * R * f] as const;
  const poly = (vals: Record<Attribute, number>) =>
    ATTRIBUTES.map((a, i) => pt(i, vals[a] / max).join(",")).join(" ");
  const hasPrev = ATTRIBUTES.some((a) => prev[a] > 0);

  return (
    <div className="relative w-full max-w-[360px] mx-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible" aria-hidden>
        <defs>
          <radialGradient id={`${id}f`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="var(--grit-gold)" stopOpacity="0.08" />
            <stop offset="100%" stopColor="var(--grit-gold)" stopOpacity="0.38" />
          </radialGradient>
        </defs>
        {/* Grid: four pentagons and the spokes. */}
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon
            key={f}
            points={ATTRIBUTES.map((_, i) => pt(i, f).join(",")).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            className={f === 1 ? "text-stone-700" : "text-stone-800"}
          />
        ))}
        {ATTRIBUTES.map((a, i) => {
          const [x, y] = pt(i, 1);
          return (
            <line
              key={a}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="currentColor"
              className="text-stone-800"
            />
          );
        })}
        {hasPrev ? (
          <polygon
            points={poly(prev)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            className="text-stone-400"
          />
        ) : null}
        <polygon
          points={poly(now)}
          fill={`url(#${id}f)`}
          stroke="var(--grit-gold)"
          strokeWidth={2}
          strokeLinejoin="round"
          style={{ filter: "drop-shadow(0 0 8px var(--grit-gold))" }}
        />
        {ATTRIBUTES.map((a, i) => {
          const [x, y] = pt(i, now[a] / max);
          const [lx, ly] = pt(i, 1.24);
          const on = hover === a;
          return (
            <g key={a}>
              <circle
                cx={x}
                cy={y}
                r={on ? 7 : 5}
                fill={ATTR_META[a].color}
                stroke="var(--grit-panel)"
                strokeWidth={2}
                style={{ transition: "r 150ms" }}
              />
              <text
                x={lx}
                y={ly - 6}
                textAnchor="middle"
                className="fill-stone-300 text-[11px] font-medium tracking-wider"
              >
                {ATTR_META[a].label}
              </text>
              <text
                x={lx}
                y={ly + 9}
                textAnchor="middle"
                className="fill-white text-[13px] tabular-nums font-display"
              >
                {now[a]}
              </text>
            </g>
          );
        })}
      </svg>
      {/* Hit targets bigger than the dots, as real buttons so keyboards can reach them. */}
      {ATTRIBUTES.map((a, i) => {
        const [x, y] = pt(i, Math.max(0.15, now[a] / max));
        return (
          <button
            key={a}
            type="button"
            aria-label={tip(a)}
            onMouseEnter={() => setHover(a)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(a)}
            onBlur={() => setHover(null)}
            className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-grit-gold"
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
          />
        );
      })}
      {hover ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded border border-grit-border bg-grit-panel px-2.5 py-1.5 text-xs text-stone-100 shadow-lg whitespace-nowrap"
        >
          {tip(hover)}
        </div>
      ) : null}
    </div>
  );
}

/**
 * XP per day as columns, this week in gold and last week as a dashed ghost column behind.
 * Only today's and the best day's values are written on the chart; hover shows the rest.
 */
export function DailyXpChart({
  now,
  prev,
  labels,
  todayIndex,
  tip,
}: {
  now: number[];
  prev: number[];
  /** Short weekday names, Monday first. */
  labels: string[];
  /** 0..6 for the current week, -1 for a past week, 7 never. */
  todayIndex: number;
  tip: (i: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...now, ...prev));
  const best = now.reduce((b, v, i) => (v > now[b] ? i : b), 0);
  return (
    <div className="relative">
      <div className="relative h-56 grid grid-cols-7 gap-2 sm:gap-3 items-end pl-8">
        {/* Recessive grid: the top and the middle, with their values. */}
        {[1, 0.5].map((f) => (
          <div
            key={f}
            aria-hidden
            className="absolute left-8 right-0 border-t border-dashed border-stone-800"
            style={{ bottom: `${f * 100}%` }}
          >
            <span className="absolute -left-8 -top-2 w-6 text-right text-[10px] text-stone-500 tabular-nums">
              {max * f}
            </span>
          </div>
        ))}
        <div aria-hidden className="absolute left-8 right-0 bottom-0 border-t border-stone-700" />
        {now.map((v, i) => {
          const future = todayIndex >= 0 && i > todayIndex;
          const isToday = i === todayIndex;
          const showValue = v > 0 && (isToday || i === best);
          return (
            <button
              key={i}
              type="button"
              aria-label={tip(i)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="relative h-full flex items-end justify-center group focus-visible:outline-2 focus-visible:outline-grit-gold rounded-sm"
            >
              {prev[i] > 0 ? (
                <span
                  aria-hidden
                  className="absolute bottom-0 inset-x-1 rounded-t-[4px] border border-b-0 border-dashed border-stone-500/70"
                  style={{ height: `${(prev[i] / max) * 100}%` }}
                />
              ) : null}
              <span
                aria-hidden
                className={`relative w-full max-w-10 rounded-t-[4px] motion-safe:transition-[height] motion-safe:duration-500 ${
                  future ? "" : "bg-gradient-to-t from-grit-gold/35 to-grit-gold"
                } ${isToday ? "shadow-[0_0_16px_-2px_var(--grit-gold)]" : ""} ${
                  hover === i ? "brightness-125" : ""
                }`}
                style={{ height: future || v === 0 ? 0 : `max(4px, ${(v / max) * 100}%)` }}
              >
                {showValue ? (
                  <span className="absolute -top-5 inset-x-0 text-center text-[11px] text-stone-100 tabular-nums">
                    {v}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-7 gap-2 sm:gap-3 pl-8 mt-1.5" aria-hidden>
        {labels.map((l, i) => (
          <span
            key={i}
            className={`text-center text-[10px] uppercase tracking-wider ${
              i === todayIndex ? "text-grit-gold" : "text-stone-500"
            }`}
          >
            {l}
          </span>
        ))}
      </div>
      {hover !== null ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute -top-2 rounded border border-grit-border bg-grit-panel px-2.5 py-1.5 text-xs text-stone-100 shadow-lg whitespace-nowrap -translate-x-1/2"
          style={{ left: `calc(2rem + (100% - 2rem) * ${(hover + 0.5) / 7})` }}
        >
          {tip(hover)}
        </div>
      ) : null}
    </div>
  );
}

/** Seven small diamonds, lit for perfect days. */
export function PerfectDots({ perfect, labels }: { perfect: boolean[]; labels: string[] }) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {perfect.map((p, i) => (
        <span key={i} className="flex flex-col items-center gap-1">
          <span
            className={`size-2.5 rotate-45 rounded-[2px] ${
              p ? "bg-grit-gold shadow-[0_0_8px_var(--grit-gold)]" : "bg-stone-800"
            }`}
          />
          <span className="text-[9px] uppercase text-stone-500">{labels[i]}</span>
        </span>
      ))}
    </div>
  );
}
