import { daysUntil } from "@/lib/aegis/deadline";

export function DueBadge({ dueDate }: { dueDate?: string }) {
  if (!dueDate) return null;
  const diff = daysUntil(dueDate);
  if (diff === null) return null;
  const due = new Date(dueDate + "T00:00:00");
  let cls = "border-dota-border text-muted-foreground";
  let label = "";
  if (diff < 0) {
    cls = "border-red-600/60 text-red-400 bg-red-950/30";
    label = `Overdue ${Math.abs(diff)}d`;
  } else if (diff === 0) {
    cls = "border-amber-500/60 text-amber-300 bg-amber-950/30";
    label = "Due today";
  } else if (diff <= 7) {
    cls = "border-amber-500/40 text-amber-300/90";
    label = `${diff}d left · ${due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  } else {
    cls = "border-dota-border text-muted-foreground";
    label = `${diff}d · ${due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  }
  return (
    <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${cls}`}>
      {label}
    </span>
  );
}

export function CreatedBadge({ createdAt }: { createdAt?: number }) {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  return (
    <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-dota-border text-muted-foreground/80">
      {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
    </span>
  );
}

export function DaysLeftBadge({ dueDate }: { dueDate?: string }) {
  if (!dueDate) return null;
  const diff = daysUntil(dueDate);
  if (diff === null) return null;
  let cls = "border-dota-border text-muted-foreground";
  let label = "";
  if (diff < 0) {
    cls = "border-red-600/60 text-red-400 bg-red-950/30";
    label = `${Math.abs(diff)}d overdue`;
  } else if (diff === 0) {
    cls = "border-amber-500/60 text-amber-300 bg-amber-950/30";
    label = "Due today";
  } else if (diff < 60) {
    cls =
      diff <= 7 ? "border-amber-500/40 text-amber-300/90" : "border-dota-border text-foreground/80";
    label = `${diff}d left`;
  } else {
    const months = Math.round(diff / 30);
    cls = "border-dota-border text-foreground/80";
    label = `${months}mo left`;
  }
  return (
    <span
      className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border tabular-nums ${cls}`}
    >
      {label}
    </span>
  );
}
