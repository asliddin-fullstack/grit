import type { CSSProperties } from "react";

/** A little spark burst around a checkbox when a habit is checked off. Hidden for reduced motion. */
export function Burst({ color }: { color: string }) {
  return (
    <span aria-hidden className="grit-burst">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} style={{ "--a": `${i * 45 + 22}deg`, "--c": color } as CSSProperties} />
      ))}
    </span>
  );
}
