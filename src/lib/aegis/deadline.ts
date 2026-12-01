// Helpers for "how many days/months left" deadline inputs.
import { todayKey } from "./store";

export type DeadlineUnit = "days" | "months";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

export function addMonths(base: Date, n: number): Date {
  const d = new Date(base);
  d.setMonth(d.getMonth() + n);
  return d;
}

export function dueDateFromRelative(n: number, unit: DeadlineUnit): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = unit === "days" ? addDays(today, n) : addMonths(today, n);
  return toKey(target);
}

export interface RelativeDeadline {
  n: number;
  unit: DeadlineUnit;
}

// Best-effort inverse for prefilling the picker when editing.
export function relativeFromDueDate(dueDate?: string): RelativeDeadline {
  if (!dueDate) return { n: 7, unit: "days" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate + "T00:00:00");
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diffDays <= 0) return { n: 1, unit: "days" };
  if (diffDays >= 60 && diffDays % 30 === 0) return { n: diffDays / 30, unit: "months" };
  return { n: diffDays, unit: "days" };
}

export function daysUntil(dueDate?: string): number | null {
  if (!dueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate + "T00:00:00");
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

export function formatDaysLeft(dueDate?: string): string | null {
  const d = daysUntil(dueDate);
  if (d === null) return null;
  if (d < 0) return `${Math.abs(d)}d overdue`;
  if (d === 0) return "Due today";
  if (d < 60) return `${d}d left`;
  const months = Math.round(d / 30);
  return `${months}mo left`;
}

// Re-export to avoid an unused import warning in build:dev when codepaths shrink.
export { todayKey };
