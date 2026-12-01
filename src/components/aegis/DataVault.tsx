import { useRef, useState } from "react";
import { useAegis, aegis } from "@/lib/aegis/store";
import { applyVault, exportVault, readVaultFile, type VaultPreview } from "@/lib/aegis/backup";
import type { BackupSchedule } from "@/lib/aegis/types";
import { Coin } from "./Coin";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type View = null | { kind: "error"; msg: string } | { kind: "ok"; msg: string };

export function DataVault({ compact = false }: { compact?: boolean }) {
  const state = useAegis();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [askPassword, setAskPassword] = useState<{ file: File } | null>(null);
  const [pwForDecrypt, setPwForDecrypt] = useState("");
  const [preview, setPreview] = useState<VaultPreview | null>(null);
  const [mode, setMode] = useState<"replace" | "merge">("replace");
  const [view, setView] = useState<View>(null);

  const [exportPw, setExportPw] = useState("");
  const [showExportPw, setShowExportPw] = useState(false);

  function pickFile() {
    setView(null);
    inputRef.current?.click();
  }

  async function tryRead(file: File, password?: string) {
    try {
      const p = await readVaultFile(file, state, password ? { password } : undefined);
      setPreview(p);
      setPendingFile(file);
      setAskPassword(null);
      setPwForDecrypt("");
    } catch (err) {
      if (err instanceof Error && err.message === "PASSWORD_REQUIRED") {
        setAskPassword({ file });
      } else {
        setView({ kind: "error", msg: err instanceof Error ? err.message : "Failed to read file" });
      }
    }
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await tryRead(file);
  }

  function confirmImport() {
    if (!preview) return;
    applyVault(preview, mode);
    setView({ kind: "ok", msg: `Vault restored (${mode}).` });
    setPreview(null);
    setPendingFile(null);
    window.setTimeout(() => setView(null), 2500);
  }

  async function doExport() {
    try {
      const pw = showExportPw && exportPw ? exportPw : undefined;
      await exportVault(state, pw ? { password: pw } : undefined);
      aegis.setBackupRan(Date.now());
      setView({ kind: "ok", msg: pw ? "Encrypted vault exported." : "Vault exported." });
      window.setTimeout(() => setView(null), 2000);
    } catch (err) {
      setView({ kind: "error", msg: err instanceof Error ? err.message : "Export failed" });
    }
  }

  if (compact) {
    return (
      <>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={() => exportVault(state)}
            className="text-[10px] uppercase tracking-widest py-1.5 bg-dota-panel hover:bg-dota-panel-light border border-dota-border rounded transition-colors"
          >
            ⬆ Export
          </button>
          <button
            onClick={pickFile}
            className="text-[10px] uppercase tracking-widest py-1.5 bg-dota-panel hover:bg-dota-panel-light border border-dota-border rounded transition-colors"
          >
            ⬇ Import
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={onFileChange}
        />
        {askPassword ? (
          <PasswordDialog
            title="Decrypt vault"
            value={pwForDecrypt}
            setValue={setPwForDecrypt}
            onCancel={() => {
              setAskPassword(null);
              setPwForDecrypt("");
            }}
            onConfirm={() => askPassword && tryRead(askPassword.file, pwForDecrypt)}
          />
        ) : null}
        {preview ? (
          <ImportPreview
            preview={preview}
            mode={mode}
            setMode={setMode}
            onCancel={() => {
              setPreview(null);
              setPendingFile(null);
            }}
            onConfirm={confirmImport}
          />
        ) : null}
        {view?.kind === "error" ? (
          <FloatingToast color="red" onClose={() => setView(null)}>
            {view.msg}
          </FloatingToast>
        ) : null}
        {view?.kind === "ok" ? <FloatingToast color="gold">{view.msg}</FloatingToast> : null}
      </>
    );
  }

  const cfg = state.settings.backup;
  const lastRun = cfg.lastRun ? new Date(cfg.lastRun).toLocaleString() : "never";

  return (
    <section className="bg-dota-panel/40 border border-dota-border rounded-lg p-6 flex flex-col gap-5">
      <div>
        <h2 className="font-display text-sm uppercase tracking-widest text-dota-gold mb-1">
          Data Vault
        </h2>
        <p className="text-[11px] text-stone-500 italic">
          Back up or restore your hero. All progress lives in this browser — export regularly.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div className="bg-dota-bg/40 border border-dota-border rounded p-3 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showExportPw}
              onChange={(e) => setShowExportPw(e.target.checked)}
              className="accent-dota-gold"
            />
            Encrypt with password
          </label>
          {showExportPw ? (
            <input
              type="password"
              value={exportPw}
              onChange={(e) => setExportPw(e.target.value)}
              placeholder="Password (min 6 chars)"
              minLength={6}
              className="bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
            />
          ) : null}
          <button
            onClick={doExport}
            disabled={showExportPw && exportPw.length < 6}
            className="px-3 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/10 hover:bg-dota-gold/20 disabled:opacity-40 border border-dota-gold/40 text-dota-gold rounded transition-colors"
          >
            ⬆ Backup now
          </button>
        </div>

        <div className="bg-dota-bg/40 border border-dota-border rounded p-3 flex flex-col gap-2">
          <label className="text-[10px] uppercase tracking-widest text-stone-500">
            Auto-backup schedule
          </label>
          <Select
            value={cfg.schedule}
            onValueChange={(v) =>
              aegis.setSettings({ backup: { ...cfg, schedule: v as BackupSchedule } })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="off">Off</SelectItem>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[10px] text-stone-500">
            Last run: <span className="text-stone-300">{lastRun}</span>
          </p>
        </div>
      </div>

      <div>
        <button
          onClick={pickFile}
          className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-panel hover:bg-dota-panel-light border border-dota-border text-stone-300 rounded transition-colors"
        >
          ⬇ Import vault…
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={onFileChange}
        />
      </div>

      {view?.kind === "error" ? <p className="text-xs text-red-400">{view.msg}</p> : null}
      {view?.kind === "ok" ? (
        <p className="text-xs text-dota-gold uppercase tracking-wider">{view.msg}</p>
      ) : null}

      {askPassword ? (
        <PasswordDialog
          title="Decrypt vault"
          value={pwForDecrypt}
          setValue={setPwForDecrypt}
          onCancel={() => {
            setAskPassword(null);
            setPwForDecrypt("");
          }}
          onConfirm={() => askPassword && tryRead(askPassword.file, pwForDecrypt)}
        />
      ) : null}
      {preview ? (
        <ImportPreview
          preview={preview}
          mode={mode}
          setMode={setMode}
          onCancel={() => {
            setPreview(null);
            setPendingFile(null);
          }}
          onConfirm={confirmImport}
        />
      ) : null}
    </section>
  );
}

function FloatingToast({
  children,
  color,
  onClose,
}: {
  children: React.ReactNode;
  color: "red" | "gold";
  onClose?: () => void;
}) {
  const cls =
    color === "red" ? "border-red-500/60 text-red-300" : "border-dota-gold/50 text-dota-gold";
  return (
    <div
      className={`fixed bottom-6 left-6 z-50 bg-dota-panel border ${cls} px-4 py-3 rounded text-xs font-display uppercase tracking-wider max-w-sm`}
    >
      {children}
      {onClose ? (
        <button onClick={onClose} className="ml-3 text-stone-500">
          ✕
        </button>
      ) : null}
    </div>
  );
}

function PasswordDialog({
  title,
  value,
  setValue,
  onCancel,
  onConfirm,
}: {
  title: string;
  value: string;
  setValue: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-dota-panel border-2 border-dota-gold/60 rounded-lg p-6 max-w-sm w-full"
      >
        <h3 className="font-display text-lg text-dota-gold uppercase tracking-widest mb-3">
          {title}
        </h3>
        <p className="text-xs text-stone-500 mb-3">
          This vault is encrypted. Enter the password used at export.
        </p>
        <input
          autoFocus
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onConfirm();
          }}
          className="w-full bg-dota-bg border border-dota-border rounded px-3 py-2 text-sm focus:outline-none focus:border-dota-gold"
          placeholder="Password"
        />
        <div className="flex justify-end gap-2 mt-4">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-stone-800 hover:bg-stone-700 text-stone-400 rounded"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
          >
            Decrypt
          </button>
        </div>
      </div>
    </div>
  );
}

function ImportPreview({
  preview,
  mode,
  setMode,
  onCancel,
  onConfirm,
}: {
  preview: VaultPreview;
  mode: "replace" | "merge";
  setMode: (m: "replace" | "merge") => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const exported =
    preview.exportedAt && preview.exportedAt !== "unknown"
      ? new Date(preview.exportedAt).toLocaleString()
      : "unknown";
  const d = preview.diff;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-dota-panel border-2 border-dota-gold/60 rounded-lg p-6 max-w-xl w-full shadow-[0_0_40px_-10px_#C2A676] my-8"
      >
        <h3 className="font-display text-lg text-dota-gold uppercase tracking-widest mb-1">
          Import Preview
        </h3>
        <p className="text-[11px] text-stone-500 italic mb-4 break-all">
          {preview.fileName} · {preview.encrypted ? "encrypted · " : ""}exported {exported}
          {preview.migrated.from !== preview.migrated.to
            ? ` · migrated v${preview.migrated.from} → v${preview.migrated.to}`
            : ` · v${preview.version}`}
        </p>

        <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
          <DiffRow label="Hero name" cur={d.heroName.current} inc={d.heroName.incoming} />
          <DiffRow
            label="Total XP delta"
            cur=""
            inc={d.xpDelta >= 0 ? `+${d.xpDelta}` : `${d.xpDelta}`}
          />
          <DiffSection label="Quests" added={d.questsAdded} replaced={d.questsReplaced} />
          <DiffSection label="Habits" added={d.habitsAdded} replaced={d.habitsReplaced} />
          <DiffSection label="Goals" added={d.goalsAdded} replaced={0} />
          <DiffSection label="Books" added={d.booksAdded} replaced={0} />
          <DiffSection label="Trophies" added={d.trophiesAdded} replaced={0} />
        </div>

        <div className="flex items-center gap-3 mb-4 text-xs text-stone-300">
          <span className="text-[10px] uppercase tracking-widest text-stone-500">Coins delta:</span>
          <span className="flex items-center gap-1">
            <Coin tier="gold" size={14} /> {d.coinDelta.gold >= 0 ? "+" : ""}
            {d.coinDelta.gold}
          </span>
          <span className="flex items-center gap-1">
            <Coin tier="silver" size={14} /> {d.coinDelta.silver >= 0 ? "+" : ""}
            {d.coinDelta.silver}
          </span>
          <span className="flex items-center gap-1">
            <Coin tier="bronze" size={14} /> {d.coinDelta.bronze >= 0 ? "+" : ""}
            {d.coinDelta.bronze}
          </span>
        </div>

        {preview.repairs.length > 0 ? (
          <details className="mb-4 bg-dota-bg/40 border border-dota-border rounded p-3 text-xs">
            <summary className="cursor-pointer text-orange-400">
              {preview.repairs.length} field{preview.repairs.length === 1 ? "" : "s"} auto-repaired
            </summary>
            <ul className="mt-2 list-disc list-inside text-stone-400 max-h-32 overflow-y-auto">
              {preview.repairs.slice(0, 30).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
              {preview.repairs.length > 30 ? <li>… {preview.repairs.length - 30} more</li> : null}
            </ul>
          </details>
        ) : null}

        <div className="flex flex-col gap-2 mb-5 text-xs">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              checked={mode === "replace"}
              onChange={() => setMode("replace")}
              className="mt-0.5 accent-dota-gold"
            />
            <span>
              <span className="text-stone-200 font-bold uppercase tracking-wider">Replace</span>
              <span className="text-stone-500 block">
                Overwrite current progress with the file's data.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              checked={mode === "merge"}
              onChange={() => setMode("merge")}
              className="mt-0.5 accent-dota-gold"
            />
            <span>
              <span className="text-stone-200 font-bold uppercase tracking-wider">Merge</span>
              <span className="text-stone-500 block">
                Keep current data, append new items, take max XP/coins.
              </span>
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-stone-800 hover:bg-stone-700 text-stone-400 rounded"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
          >
            Restore ({mode})
          </button>
        </div>
      </div>
    </div>
  );
}

function DiffRow({ label, cur, inc }: { label: string; cur: string; inc: string }) {
  return (
    <div className="bg-dota-bg/40 border border-dota-border rounded p-2">
      <p className="text-[10px] uppercase tracking-widest text-stone-500">{label}</p>
      <p className="text-sm text-stone-200 truncate">
        {cur ? <span className="text-stone-500">{cur} → </span> : null}
        <span className="text-dota-gold">{inc}</span>
      </p>
    </div>
  );
}

function DiffSection({
  label,
  added,
  replaced,
}: {
  label: string;
  added: number;
  replaced: number;
}) {
  return (
    <div className="bg-dota-bg/40 border border-dota-border rounded p-2">
      <p className="text-[10px] uppercase tracking-widest text-stone-500">{label}</p>
      <p className="text-sm text-stone-200 tabular-nums">
        +{added} added · {replaced} replaced
      </p>
    </div>
  );
}
