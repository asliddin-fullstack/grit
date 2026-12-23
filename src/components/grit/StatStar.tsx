import { useEffect, useRef, useState, type PointerEvent } from "react";
import { attrLevel } from "@/lib/grit/leveling";
import { ATTRIBUTES, ATTR_META, type Hero } from "@/lib/grit/types";
import { useT } from "@/lib/i18n/react";

const SIZE = 240;
const C = SIZE / 2;
const R = 78; // ground radius
const WALL = 12; // height of the gem's sides
const CROWN = 42; // extra height of the faceted top at the centre
const PITCH = (38 * Math.PI) / 180; // camera looks down at this angle
const DIST = 520; // perspective distance
const SPIN = (2 * Math.PI) / 40_000; // one turn every 40 s
const LIGHT = norm([-0.6, 0.55, -0.6]); // in camera space: from the upper left, toward the viewer

type V3 = [number, number, number];

function norm(v: V3): V3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Ground point on axis i (0 = front, clockwise seen from above) at fraction f of the radius. */
function ground(i: number, f: number, y = 0): V3 {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / ATTRIBUTES.length;
  return [Math.cos(a) * R * f, y, Math.sin(a) * R * f];
}

/** Turn by yaw around the vertical axis, tilt toward the camera, and project. */
function camera(p: V3, yaw: number) {
  const [x, y, z] = p;
  const x1 = x * Math.cos(yaw) - z * Math.sin(yaw);
  const z1 = x * Math.sin(yaw) + z * Math.cos(yaw);
  const y2 = y * Math.cos(PITCH) + z1 * Math.sin(PITCH);
  const z2 = -y * Math.sin(PITCH) + z1 * Math.cos(PITCH);
  const s = DIST / (DIST + z2);
  return { cam: [x1, y2, z2] as V3, x: C + x1 * s, y: C + 14 - y2 * s, depth: z2 };
}

const pts = (ps: { x: number; y: number }[]) =>
  ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

function reducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The hero's five attribute levels as a 3D gem standing on a pentagon board. Each corner
 * reaches out as far as that attribute's level; the gem has a faceted crown, lit from one side
 * so the faces catch the light as it turns. It rises when it first appears, turns slowly,
 * stops while the pointer is over it, and can be spun by dragging. With reduced motion it
 * stands still. Labels and hit targets carry the numbers for touch, keyboard and screen readers.
 */
export function StatStar({ hero, className = "" }: { hero: Hero; className?: string }) {
  const { t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const [, setFrame] = useState(0);
  const view = useRef({ yaw: -0.35, grow: 0, vel: 0, held: false, over: false, lastX: 0 });

  const stats = ATTRIBUTES.map((a) => ({ a, meta: ATTR_META[a], ...attrLevel(hero, a) }));
  // Scale to the strongest attribute, rounded up to a multiple of 5 so the size stays stable.
  const max = Math.max(5, Math.ceil(Math.max(...stats.map((s) => s.level)) / 5) * 5);
  const tip = hover === null ? null : stats[hover];

  useEffect(() => {
    const v = view.current;
    if (reducedMotion()) {
      v.grow = 1;
      setFrame((n) => n + 1);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      v.grow = Math.min(1, v.grow + dt / 1100);
      if (!v.held) {
        if (Math.abs(v.vel) > 0.00002) {
          v.yaw += v.vel * dt;
          v.vel *= Math.pow(0.995, dt); // drag inertia fades out
        } else if (!v.over) {
          v.yaw += SPIN * dt;
        }
      }
      setFrame((n) => (n + 1) % 1_000_000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const v = view.current;
  const g = 1 - Math.pow(1 - v.grow, 3); // ease-out rise
  const yaw = v.yaw - (1 - g) * 1.2;
  const f = stats.map((s) => Math.max(0.08, s.level / max) * (0.35 + 0.65 * g));
  const base = f.map((fi, i) => camera(ground(i, fi), yaw));
  const top = f.map((fi, i) => camera(ground(i, fi, WALL * g), yaw));
  const apex = camera([0, (WALL + CROWN) * g, 0], yaw);

  type Face = { key: string; p: ReturnType<typeof camera>[] };
  const faces: Face[] = [];
  for (let i = 0; i < stats.length; i++) {
    const j = (i + 1) % stats.length;
    faces.push({ key: `w${i}`, p: [base[i], base[j], top[j], top[i]] });
    faces.push({ key: `c${i}`, p: [top[i], top[j], apex] });
  }
  const shaded = faces
    .map((fc) => {
      const [a, b, c] = fc.p.map((q) => q.cam);
      const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = norm([
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ]);
      // Point the normal away from the gem's centre so the lighting is consistent.
      const mid = fc.p.reduce<V3>(
        (m, q) => [m[0] + q.cam[0], m[1] + q.cam[1], m[2] + q.cam[2]],
        [0, 0, 0],
      );
      const centre = camera([0, (WALL * g) / 2, 0], yaw).cam;
      const out: V3 = [
        mid[0] / fc.p.length - centre[0],
        mid[1] / fc.p.length - centre[1],
        mid[2] / fc.p.length - centre[2],
      ];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
      const facing = n[2] < 0.05; // toward the camera
      const light = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const depth = fc.p.reduce((d, q) => d + q.depth, 0) / fc.p.length;
      // Side walls sit in shadow; the crown facets carry the highlights.
      return { ...fc, facing, light: fc.key[0] === "w" ? light * 0.55 : light, depth };
    })
    .filter((fc) => fc.facing)
    .sort((a, b) => b.depth - a.depth);

  const rings = [0.25, 0.5, 0.75, 1].map((r) => stats.map((_, i) => camera(ground(i, r), yaw)));
  const labels = stats.map((_, i) => camera(ground(i, 1.32), yaw));

  function down(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    v.held = true;
    v.vel = 0;
    v.lastX = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!v.held) return;
    const dx = e.clientX - v.lastX;
    v.lastX = e.clientX;
    v.yaw += dx * 0.012;
    v.vel = (dx * 0.012) / 16;
    if (reducedMotion()) setFrame((n) => n + 1);
  }
  function up() {
    v.held = false;
  }

  return (
    <div
      className={`touch-pan-y select-none cursor-grab active:cursor-grabbing ${className}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerEnter={() => (v.over = true)}
      onPointerLeave={() => (v.over = false)}
    >
      <figure className="relative" aria-label={t("stats.label")}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-auto overflow-visible" aria-hidden>
          <defs>
            <radialGradient id="gem-floor" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--grit-gold)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--grit-gold)" stopOpacity={0} />
            </radialGradient>
          </defs>
          <ellipse
            cx={C}
            cy={C + 14}
            rx={R * 1.05}
            ry={R * 1.05 * Math.sin(PITCH)}
            fill="url(#gem-floor)"
          />
          {rings.map((ring, k) => (
            <polygon
              key={k}
              points={pts(ring)}
              fill="none"
              stroke="var(--grit-border)"
              strokeWidth={1}
              opacity={k === 3 ? 0.9 : 0.45}
            />
          ))}
          {rings[3].map((p, i) => (
            <line
              key={i}
              x1={C}
              y1={C + 14}
              x2={p.x}
              y2={p.y}
              stroke="var(--grit-border)"
              opacity={0.45}
            />
          ))}
          {shaded.map((fc) => (
            <g key={fc.key}>
              <polygon points={pts(fc.p)} fill="var(--grit-gold)" />
              <polygon
                points={pts(fc.p)}
                fill={fc.light > 0.5 ? "white" : "black"}
                fillOpacity={
                  fc.light > 0.5 ? (fc.light - 0.5) * 1.1 : Math.min(0.75, (0.5 - fc.light) * 1.3)
                }
                stroke="var(--grit-gold)"
                strokeOpacity={0.9}
                strokeWidth={0.8}
                strokeLinejoin="round"
              />
            </g>
          ))}
          {top.map((p, i) => (
            <circle
              key={stats[i].a}
              cx={p.x}
              cy={p.y}
              r={hover === i ? 4.5 : 3.2}
              fill={stats[i].meta.color}
              stroke="var(--grit-panel)"
              strokeWidth={1.5}
            />
          ))}
          {labels.map((p, i) => {
            const s = stats[i];
            const anchor = Math.abs(p.x - C) < 10 ? "middle" : p.x > C ? "start" : "end";
            return (
              <text
                key={s.a}
                x={p.x}
                y={p.y}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="fill-stone-300 text-[13px]"
              >
                <tspan fill={s.meta.color}>● </tspan>
                {s.meta.label} <tspan className="fill-stone-100 font-semibold">{s.level}</tspan>
              </text>
            );
          })}
        </svg>
        {/* Hit targets on the labels, for hover, touch and keyboard focus. */}
        {labels.map((p, i) => {
          const s = stats[i];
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
              onFocus={() => {
                v.over = true;
                setHover(i);
              }}
              onBlur={() => {
                v.over = false;
                setHover(null);
              }}
              className="absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-grit-gold"
              style={{ left: `${(p.x / SIZE) * 100}%`, top: `${(p.y / SIZE) * 100}%` }}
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
