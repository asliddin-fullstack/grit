import { Modal } from "./Modal";
import { useT } from "@/lib/i18n/react";

/** Small accessible confirmation shown before any destructive delete. */
export function ConfirmDelete({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const heading = title ?? t("common.deleteThis");
  return (
    <Modal
      open={open}
      onClose={onClose}
      label={heading}
      overlayClassName="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      className="w-full max-w-sm rounded-lg border-2 border-grit-gold/50 bg-grit-panel p-5 shadow-[0_0_40px_-10px_#C2A676] outline-none"
    >
      <h3 className="font-display text-base uppercase tracking-widest text-grit-gold">{heading}</h3>
      {description ? <p className="mt-2 text-sm text-stone-300">{description}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-grit-border px-4 py-2 text-xs uppercase tracking-widest text-stone-300 hover:bg-grit-panel-light"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className="rounded border border-red-500/60 bg-red-500/15 px-4 py-2 text-xs uppercase tracking-widest text-red-300 hover:bg-red-500/25"
        >
          {confirmLabel ?? t("common.delete")}
        </button>
      </div>
    </Modal>
  );
}
