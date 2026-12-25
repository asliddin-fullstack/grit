// "Share my progress": draws a 1080×1350 card (Instagram portrait) and hands it to the
// share sheet, or downloads it where sharing files isn't supported.
import { attrLevel, levelProgress, rankForLevel, totalXp } from "./leveling";
import { weekOf } from "./schedule";
import { weekReview } from "./review";
import { todayKey } from "./store";
import { ATTRIBUTES, type GritState } from "./types";
import { tNow, type MessageKey } from "@/lib/i18n";

const W = 1080;
const H = 1350;

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function fontOf(selector: string, fallback: string): string {
  const el = document.querySelector(selector);
  return (el && getComputedStyle(el).fontFamily) || fallback;
}

/** Draws the card. Kept separate from sharing so it can be previewed or tested. */
export async function drawShareCard(state: GritState): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas not supported");

  const gold = cssVar("--grit-gold", "#c2a676");
  // Use the fonts the page actually renders with (theme variables can point at other variables).
  const heading = fontOf("h1, h2, .font-display", "serif");
  const body = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  // Canvas only uses fonts that are already loaded at that weight.
  await Promise.all(
    [`700 92px ${heading}`, `600 34px ${body}`, `400 30px ${body}`].map((f) =>
      document.fonts?.load(f).catch(() => undefined),
    ),
  );
  const total = totalXp(state.hero);
  const lvl = levelProgress(total);
  const rank = rankForLevel(lvl.level);
  const today = todayKey();
  const week = weekReview(state, weekOf(today), today);
  const best = state.habits.reduce((m, h) => Math.max(m, h.streak), 0);

  // Background: deep panel with a soft gold glow at the top.
  c.fillStyle = "#0b0e11";
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 260, 40, W / 2, 260, 720);
  glow.addColorStop(0, "rgba(194,166,118,0.28)");
  glow.addColorStop(1, "rgba(194,166,118,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgba(194,166,118,0.45)";
  c.lineWidth = 3;
  c.strokeRect(36, 36, W - 72, H - 72);

  c.textAlign = "center";
  c.fillStyle = gold;
  c.font = `600 34px ${body}`;
  c.fillText("G R I T", W / 2, 120);

  c.fillStyle = "#ffffff";
  c.font = `700 92px ${heading}`;
  c.fillText(fit(c, state.hero.name, W - 200), W / 2, 280);
  c.fillStyle = gold;
  c.font = `500 40px ${body}`;
  c.fillText(tNow("dash.levelRank", { n: lvl.level, rank: rank.name }).toUpperCase(), W / 2, 350);

  // Level bar.
  roundRect(c, 160, 400, W - 320, 22, 11, "rgba(255,255,255,0.08)");
  roundRect(c, 160, 400, ((W - 320) * lvl.pct) / 100, 22, 11, gold);

  // Three stats.
  const stats: [string, string][] = [
    [total.toLocaleString(), tNow("share.totalXp")],
    [String(best), tNow("share.bestStreak")],
    [week.rate === null ? "—" : `${Math.round(week.rate * 100)}%`, tNow("share.thisWeek")],
  ];
  stats.forEach(([value, label], i) => {
    const x = 210 + i * 330;
    c.fillStyle = "#ffffff";
    c.font = `700 72px ${heading}`;
    c.fillText(value, x, 560);
    c.fillStyle = "#a8a29e";
    c.font = `400 30px ${body}`;
    c.fillText(label, x, 610);
  });

  // Attribute bars, scaled to the strongest one.
  const levels = ATTRIBUTES.map((a) => attrLevel(state.hero, a).level);
  const top = Math.max(1, ...levels);
  c.textAlign = "left";
  ATTRIBUTES.forEach((a, i) => {
    const y = 720 + i * 104;
    const color = cssVar(`--${a}`, gold);
    c.fillStyle = "#e7e5e4";
    c.font = `600 34px ${body}`;
    c.fillText(tNow(`attr.${a}.full` as MessageKey), 140, y + 30);
    roundRect(c, 440, y + 4, 420, 30, 15, "rgba(255,255,255,0.07)");
    roundRect(c, 440, y + 4, Math.max(30, (420 * levels[i]) / top), 30, 15, color);
    c.fillStyle = "#ffffff";
    c.textAlign = "right";
    c.fillText(String(levels[i]), W - 140, y + 30);
    c.textAlign = "left";
  });

  c.textAlign = "center";
  c.fillStyle = "#78716c";
  c.font = `400 30px ${body}`;
  c.fillText("grit.uz", W / 2, H - 90);
  return canvas;
}

/** Shrinks long names with an ellipsis so they stay inside the frame. */
function fit(c: CanvasRenderingContext2D, text: string, max: number): string {
  if (c.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && c.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

/** Shares the card as a PNG (phones), or downloads it. Returns how it went. */
export async function shareProgress(
  state: GritState,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const canvas = await drawShareCard(state);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("Could not draw the card");
  const file = new File([blob], "grit-progress.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Grit", text: tNow("share.text") });
      return "shared";
    } catch (err) {
      if ((err as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
