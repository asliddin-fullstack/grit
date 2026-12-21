import { daysUntil } from "@/lib/aegis/deadline";
import { shortDate } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";

export function DueBadge({ dueDate }: { dueDate?: string }) {
  const { t, lang } = useT();
  if (!dueDate) return null;
  const diff = daysUntil(dueDate);
  if (diff === null) return null;
  const due = new Date(dueDate + "T00:00:00");
  let cls = "border-dota-border text-muted-foreground";
  let label = "";
  if (diff < 0) {
    cls = "border-red-600/60 text-red-400 bg-red-950/30";
    label = t("due.overdue", { n: Math.abs(diff) });
  } else if (diff === 0) {
    cls = "border-amber-500/60 text-amber-300 bg-amber-950/30";
    label = t("due.today");
  } else if (diff <= 7) {
    cls = "border-amber-500/40 text-amber-300/90";
    label = t("due.left", { n: diff, date: shortDate(due, lang) });
  } else {
    cls = "border-dota-border text-muted-foreground";
    label = t("due.far", { n: diff, date: shortDate(due, lang) });
  }
  return (
    <span className={`text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${cls}`}>
      {label}
    </span>
  );
}

export function CreatedBadge({ createdAt }: { createdAt?: number }) {
  const { lang } = useT();
  if (!createdAt) return null;
  const d = new Date(createdAt);
  return (
    <span className="text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-dota-border text-muted-foreground/80">
      {shortDate(d, lang)}
    </span>
  );
}

export function DaysLeftBadge({ dueDate }: { dueDate?: string }) {
  const { t } = useT();
  if (!dueDate) return null;
  const diff = daysUntil(dueDate);
  if (diff === null) return null;
  let cls = "border-dota-border text-muted-foreground";
  let label = "";
  if (diff < 0) {
    cls = "border-red-600/60 text-red-400 bg-red-950/30";
    label = t("due.overdueShort", { n: Math.abs(diff) });
  } else if (diff === 0) {
    cls = "border-amber-500/60 text-amber-300 bg-amber-950/30";
    label = t("due.today");
  } else if (diff < 60) {
    cls =
      diff <= 7 ? "border-amber-500/40 text-amber-300/90" : "border-dota-border text-foreground/80";
    label = t("due.leftShort", { n: diff });
  } else {
    const months = Math.round(diff / 30);
    cls = "border-dota-border text-foreground/80";
    label = t("due.monthsLeft", { n: months });
  }
  return (
    <span
      className={`text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded border tabular-nums ${cls}`}
    >
      {label}
    </span>
  );
}
