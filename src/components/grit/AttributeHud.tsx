import { useEffect, useRef, useState } from "react";
import { hudChanges, hudScale, hudStats, type HudStat } from "@/lib/grit/hud";
import { ATTR_META, type Hero } from "@/lib/grit/types";
import { useT } from "@/lib/i18n/react";
import { StatStar } from "./StatStar";
import type { HudHandle, SceneStat } from "./hudScene";

// Fades the panel edges into the page so the hologram has no visible box.
const EDGE =
  "linear-gradient(to right, transparent, #000 4%, #000 96%, transparent), linear-gradient(to bottom, transparent, #000 6%, #000 90%, transparent)";

/** Mix a hex colour toward white so the hologram reads as light, not paint. */
function lighten(hex: string, f: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex.trim() || "#f0c77e";
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (255 - c) * f));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    holo: lighten(v("--grit-gold"), 0.25),
    bg: v("--grit-bg") || "#0b0e11",
    attr: (a: string) => v(`--${a}`) || "#ffffff",
  };
}

/**
 * The hero's five attributes as a holographic HUD (three.js, loaded on demand). Drag to turn it,
 * hover or tap a readout to lock on. When XP or a level comes in, that readout glitches and a
 * shockwave marks the level-up. Falls back to the flat StatStar where WebGL is missing.
 */
export function AttributeHud({ hero, className = "" }: { hero: Hero; className?: string }) {
  const { t, lang } = useT();
  const host = useRef<HTMLDivElement>(null);
  const hud = useRef<HudHandle | null>(null);
  const prev = useRef<HudStat[] | null>(null);
  const [failed, setFailed] = useState(false);

  const stats = hudStats(hero);
  const scale = hudScale(stats.map((s) => s.level));

  const toScene = (list: HudStat[], color: (a: string) => string): SceneStat[] =>
    list.map((s) => {
      const meta = ATTR_META[s.attr];
      const pct = Math.round(s.pct);
      return {
        short: meta.label,
        level: s.level,
        pct: s.pct,
        color: color(s.attr),
        sub: t("hud.sub", { pct }),
        detail: t("hud.detail", { attr: meta.full, pct, n: s.level + 1 }),
        aria: t("stats.point", { attr: meta.full, n: s.level, into: s.into, need: s.need }),
      };
    });
  // The effects below read the newest values through this ref, so they need not re-run per render.
  const latest = useRef({ stats, scale, toScene });
  latest.current = { stats, scale, toScene };

  // Build the scene once per language; rebuilt so its fixed labels follow the UI language.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    let observer: MutationObserver | null = null;
    import("./hudScene")
      .then(({ createHud }) => {
        if (!alive) return;
        const c = themeColors();
        const { stats: s, scale: sc, toScene: map } = latest.current;
        hud.current = createHud(
          el,
          map(s, c.attr),
          sc,
          {
            title: `Grit // ${t("stats.label")}`,
            live: t("hud.live"),
            power: t("hud.power"),
            levelUp: t("levelUp.title"),
          },
          {
            reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
            holo: c.holo,
            bg: c.bg,
          },
        );
        prev.current = s;
        observer = new MutationObserver(() => {
          const n = themeColors();
          hud.current?.setColors(n.holo, n.bg);
          const { stats: cur, scale: cs, toScene: m } = latest.current;
          hud.current?.update(m(cur, n.attr), cs, []);
        });
        observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      observer?.disconnect();
      hud.current?.dispose();
      hud.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt only when the language changes
  }, [lang]);

  // Feed new XP into the running scene.
  const key = stats.map((s) => `${s.level}:${s.into}`).join("|");
  useEffect(() => {
    if (!hud.current) return;
    const { stats: s, scale: sc, toScene: map } = latest.current;
    const changes = prev.current ? hudChanges(prev.current, s) : [];
    prev.current = s;
    hud.current.update(map(s, themeColors().attr), sc, changes);
  }, [key]);

  if (failed) return <StatStar hero={hero} className={className} />;

  return (
    <figure
      aria-label={t("stats.label")}
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        aspectRatio: "540 / 420",
        maskImage: EDGE,
        WebkitMaskImage: EDGE,
        maskComposite: "intersect",
        WebkitMaskComposite: "source-in",
      }}
    >
      <div ref={host} className="absolute inset-0" />
    </figure>
  );
}
