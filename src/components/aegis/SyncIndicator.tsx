import { useSyncStatus, type SyncStatus } from "@/lib/aegis/cloud";

import { useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";

const DOT: Record<SyncStatus, string> = {
  saved: "bg-emerald-500/70",
  saving: "bg-dota-gold animate-pulse",
  offline: "bg-amber-500",
  error: "bg-red-500",
};

/** Small cloud-sync status: a dot plus a short label (always announced to screen readers). */
export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const status = useSyncStatus();
  const { t } = useT();
  const meta = {
    dot: DOT[status],
    label: t(`sync.${status}.label` as MessageKey),
    text: t(`sync.${status}.text` as MessageKey),
  };
  return (
    <div
      role="status"
      aria-live="polite"
      title={meta.label}
      className="flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-stone-400"
    >
      <span aria-hidden="true" className={`inline-block size-1.5 rounded-full ${meta.dot}`} />
      <span className="sr-only">{meta.label}</span>
      {compact ? null : <span aria-hidden="true">{meta.text}</span>}
    </div>
  );
}
