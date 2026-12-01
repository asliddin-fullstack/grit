// Deterministic color per tag string.
export function tagHue(tag: string): number {
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function tagStyle(tag: string): React.CSSProperties {
  const h = tagHue(tag);
  return {
    color: `hsl(${h} 70% 75%)`,
    background: `hsl(${h} 60% 18% / 0.6)`,
    borderColor: `hsl(${h} 60% 45% / 0.55)`,
  };
}

export const TAG_SUGGESTIONS = ["work", "study", "fitness", "chores", "social", "creative"];

export function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,\s]+/)
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0 && t.length <= 24),
    ),
  ).slice(0, 6);
}
