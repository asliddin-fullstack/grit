import { useEffect, useState } from "react";
import { todayKey } from "@/lib/aegis/store";

/**
 * Returns the current YYYY-MM-DD local key, re-rendering at midnight
 * (or every 60s, whichever comes first) so habit "today" checks reset
 * correctly when the page is left open across days.
 */
export function useTodayKey(): string {
  const [today, setToday] = useState(() => todayKey());
  useEffect(() => {
    let stopped = false;
    function tick() {
      if (stopped) return;
      const next = todayKey();
      setToday((cur) => (cur === next ? cur : next));
    }
    const id = window.setInterval(tick, 30_000);
    const visHandler = () => tick();
    window.addEventListener("focus", visHandler);
    document.addEventListener("visibilitychange", visHandler);
    return () => {
      stopped = true;
      window.clearInterval(id);
      window.removeEventListener("focus", visHandler);
      document.removeEventListener("visibilitychange", visHandler);
    };
  }, []);
  return today;
}
