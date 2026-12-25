import { attrLevel } from "./leveling";
import { ATTRIBUTES, type Attribute, type Hero } from "./types";

export interface HudStat {
  attr: Attribute;
  level: number;
  /** Progress to the next level, 0–100. */
  pct: number;
  into: number;
  need: number;
}

export function hudStats(hero: Hero): HudStat[] {
  return ATTRIBUTES.map((attr) => {
    const p = attrLevel(hero, attr);
    return { attr, level: p.level, pct: p.pct, into: p.into, need: p.need };
  });
}

/** The level the outer ring stands for: the top level rounded up to a multiple of 5, at least 5. */
export function hudScale(levels: number[]): number {
  return Math.max(5, Math.ceil(Math.max(0, ...levels) / 5) * 5);
}

export type HudChange = { index: number; kind: "level" | "xp" };

/** What changed between two snapshots, so the hologram can celebrate it. */
export function hudChanges(prev: HudStat[], next: HudStat[]): HudChange[] {
  const out: HudChange[] = [];
  next.forEach((s, i) => {
    const p = prev[i];
    if (!p) return;
    if (s.level > p.level) out.push({ index: i, kind: "level" });
    else if (s.level === p.level && s.into > p.into) out.push({ index: i, kind: "xp" });
  });
  return out;
}
