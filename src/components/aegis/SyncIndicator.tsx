import { useSyncStatus, type SyncStatus } from "@/lib/aegis/cloud";

const META: Record<SyncStatus, { label: string; dot: string; text: string }> = {
  saved: { label: "All changes saved", dot: "bg-emerald-500/70", text: "Saved" },
  saving: { label: "Saving changes…", dot: "bg-dota-gold animate-pulse", text: "Saving…" },
  offline: {
    label: "Offline: changes are kept on this device and will sync when you reconnect",
    dot: "bg-amber-500",
    text: "Offline",
  },
  error: {
    label: "Sync error: changes are kept on this device, retrying",
    dot: "bg-red-500",
    text: "Sync error",
  },
};

/** Small cloud-sync status: a dot plus a short label (always announced to screen readers). */
export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const status = useSyncStatus();
  const meta = META[status];
  return (
    <div
      role="status"
      aria-live="polite"
      title={meta.label}
      className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-stone-500"
    >
      <span aria-hidden="true" className={`inline-block size-1.5 rounded-full ${meta.dot}`} />
      <span className="sr-only">{meta.label}</span>
      {compact ? null : <span aria-hidden="true">{meta.text}</span>}
    </div>
  );
}
