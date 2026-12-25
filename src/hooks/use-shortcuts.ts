import { useEffect, useRef } from "react";

export type ShortcutHandler = (e: KeyboardEvent) => void;

export interface ShortcutMap {
  newHabit?: ShortcutHandler;
  newQuest?: ShortcutHandler;
  newTome?: ShortcutHandler;
  palette?: ShortcutHandler;
}

function isTyping(el: EventTarget | null) {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return false;
}

export function useShortcuts(map: ShortcutMap) {
  // Keep the latest handlers in a ref so the listener registers once, not on every render.
  const mapRef = useRef(map);
  mapRef.current = map;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const map = mapRef.current;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const typing = isTyping(e.target);
      // Single keys too (N, Q, B, /), when nothing is being typed and no dialog is open.
      if (!mod && !e.altKey && !typing && !document.querySelector('[role="dialog"]')) {
        const single: Record<string, ShortcutHandler | undefined> = {
          n: map.newHabit,
          q: map.newQuest,
          b: map.newTome,
          "/": map.palette,
        };
        const run = single[k];
        if (run && !e.repeat) {
          e.preventDefault();
          run(e);
        }
        return;
      }
      if (!mod || !e.shiftKey) return;
      // Palette is allowed even while typing
      if (k === "g" && map.palette) {
        e.preventDefault();
        map.palette(e);
        return;
      }
      if (typing) return;
      if (k === "h" && map.newHabit) {
        e.preventDefault();
        map.newHabit(e);
      } else if (k === "q" && map.newQuest) {
        e.preventDefault();
        map.newQuest(e);
      } else if (k === "b" && map.newTome) {
        e.preventDefault();
        map.newTome(e);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
