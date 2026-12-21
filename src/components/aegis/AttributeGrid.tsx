import { ATTR_META, type Attribute } from "@/lib/aegis/types";
import { attrLevel } from "@/lib/aegis/leveling";
import { useAegis } from "@/lib/aegis/store";

export function AttributeGrid() {
  const state = useAegis();
  return (
    <section className="grid grid-cols-2 md:grid-cols-5 gap-4 lg:mt-[15px]">
      {(Object.keys(ATTR_META) as Attribute[]).map((attr) => {
        const meta = ATTR_META[attr];
        const { level, pct, into, need } = attrLevel(state.hero, attr);
        return (
          <div
            key={attr}
            className="bg-dota-panel metallic-bevel p-4 rounded group hover:bg-dota-panel-light transition-colors"
          >
            <div className="flex justify-between items-center mb-1">
              <span
                className="font-bold text-xs tracking-widest uppercase"
                style={{ color: meta.color }}
              >
                {meta.label}
              </span>
              <span className="text-lg font-display">{level}</span>
            </div>
            <div className="h-1.5 bg-black/40 rounded-full mb-2 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: meta.color,
                  boxShadow: `0 0 8px ${meta.color}`,
                }}
              />
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-[10px] text-stone-400 uppercase">{meta.tagline}</span>
              <span className="text-[10px] text-stone-500 tabular-nums">
                {into}/{need}
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
