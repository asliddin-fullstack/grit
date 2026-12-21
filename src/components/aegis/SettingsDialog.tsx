import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { aegis, disconnectCloud, useAegis } from "@/lib/aegis/store";
import { deleteAccount } from "@/lib/aegis/cloud";
import { isImageSrc, uploadImageFile } from "@/lib/aegis/images";
import { Modal } from "./Modal";
import { LanguageSection } from "./LanguageSection";
import { fill, useT } from "@/lib/i18n/react";
import type { MessageKey } from "@/lib/i18n";
import {
  DARK_THEMES,
  FONT_OPTIONS,
  LIGHT_THEMES,
  type FontName,
  type ThemeName,
} from "@/lib/aegis/types";

const EMOJIS = [
  "🛡️",
  "⚔️",
  "🏹",
  "🔥",
  "❄️",
  "🌙",
  "☀️",
  "🐉",
  "🦊",
  "🦉",
  "⚒️",
  "📖",
  "🧪",
  "🪄",
  "🌲",
  "💎",
];

type Tab = "profile" | "appearance" | "audio" | "language";

const TAB_LABEL: Record<Tab, MessageKey> = {
  profile: "settings.tab.profile",
  appearance: "settings.tab.appearance",
  audio: "settings.tab.audio",
  language: "settings.tab.language",
};

export function SettingsDialog({
  open,
  onClose,
  initialTab = "profile",
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: Tab;
}) {
  const state = useAegis();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [name, setName] = useState(state.hero.name);
  const [avatar, setAvatar] = useState(state.hero.avatar);
  const fileRef = useRef<HTMLInputElement>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t: tr } = useT();

  // Re-read the hero every time the dialog opens so a synced update is never overwritten
  // by values captured at first mount.
  useEffect(() => {
    if (!open) return;
    const hero = aegis.getState().hero;
    setName(hero.name);
    setAvatar(hero.avatar);
    setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    supabase.auth.getUser().then(({ data }) => setAccountEmail(data.user?.email ?? null));
  }, [open]);

  async function handleSignOut() {
    onClose();
    await queryClient.cancelQueries();
    queryClient.clear();
    // Let the final save land (and the local cache be cleared) before the token goes away,
    // but never block sign-out for long; an unsaved cache stays and uploads next sign-in.
    await Promise.race([
      disconnectCloud({ forget: true }),
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (!open) return null;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setUploading(true);
    try {
      setAvatar(await uploadImageFile(f, 256, 0.7));
    } catch {
      toast.error(tr("settings.badImage"));
    } finally {
      setUploading(false);
    }
  }

  function saveProfile() {
    aegis.setHero({ name: name.trim() || tr("settings.heroDefault"), avatar });
  }

  return (
    <Modal
      open
      onClose={onClose}
      label={tr("settings.title")}
      overlayClassName="fixed inset-0 z-[55] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      className="bg-dota-panel border-2 border-dota-gold/60 rounded-lg shadow-[0_0_40px_-10px_#C2A676] w-full max-w-2xl my-8 overflow-hidden outline-none"
    >
      <div>
        <header className="flex items-center justify-between border-b border-dota-border px-5 py-3">
          <h3 className="font-display text-lg text-dota-gold uppercase tracking-widest">
            {tr("settings.title")}
          </h3>
          <button
            onClick={onClose}
            className="aegis-touch grid place-items-center text-stone-400 hover:text-stone-200 text-lg leading-none"
            aria-label={tr("common.close")}
          >
            ✕
          </button>
        </header>

        <nav className="flex overflow-x-auto [scrollbar-width:none] border-b border-dota-border bg-dota-bg/40">
          {(["profile", "appearance", "audio", "language"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 shrink-0 whitespace-nowrap px-2 sm:px-3 py-3 text-[10px] sm:text-[11px] uppercase tracking-wider sm:tracking-widest font-display transition-colors ${
                tab === t
                  ? "text-dota-gold border-b-2 border-dota-gold bg-dota-panel/50"
                  : "text-stone-400 hover:text-stone-200"
              }`}
            >
              {tr(TAB_LABEL[t])}
            </button>
          ))}
        </nav>

        <div className="p-4 sm:p-6 max-h-[70vh] overflow-y-auto">
          {tab === "profile" ? (
            <div className="flex flex-col gap-5">
              <div className="p-3 bg-dota-bg/40 border border-dota-border rounded-lg flex items-center gap-3">
                <div className="size-9 shrink-0 rounded-full bg-dota-gold/15 border border-dota-gold/40 grid place-items-center text-dota-gold text-sm font-display">
                  {(accountEmail ?? "?").slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-widest text-stone-400">
                    {tr("settings.signedInAs")}
                  </p>
                  <p className="text-sm text-foreground/80 truncate">{accountEmail ?? "…"}</p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="shrink-0 px-3 py-2 text-[11px] uppercase tracking-widest font-display border border-dota-border rounded text-stone-400 hover:text-dota-gold hover:border-dota-gold/50 transition-colors"
                >
                  {tr("settings.signOut")}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  aegis.setSettings({ tourSeen: false });
                  onClose();
                }}
                className="self-start min-h-10 px-3 text-xs uppercase tracking-widest font-display border border-dota-border rounded text-stone-300 hover:text-dota-gold hover:border-dota-gold/50"
              >
                {tr("settings.showTour")}
              </button>
              <div className="p-3 border border-red-900/50 rounded-lg flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-widest text-red-400/80">
                    {tr("settings.danger")}
                  </p>
                  <p className="text-xs text-stone-400">{tr("settings.dangerHint")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="shrink-0 px-3 py-2 text-[11px] uppercase tracking-widest font-display border border-red-900/60 rounded text-red-400 hover:bg-red-950/40 transition-colors"
                >
                  {tr("settings.deleteAccount")}
                </button>
              </div>
              <div className="flex items-center gap-4 sm:gap-5">
                <div className="size-20 rounded-lg border-2 border-dota-gold/60 bg-dota-bg flex items-center justify-center overflow-hidden shrink-0">
                  {isImageSrc(avatar) ? (
                    <img
                      src={avatar}
                      alt={tr("settings.avatar")}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl">{avatar || "🛡️"}</span>
                  )}
                </div>
                <div className="flex-1 aegis-field">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="aegis-input"
                    aria-label={tr("settings.heroName")}
                    placeholder=" "
                    maxLength={60}
                  />
                  <span className="aegis-label">{tr("settings.heroName")}</span>
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-widest text-stone-400 mb-2">
                  {tr("settings.avatar")}
                </p>
                <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                  {EMOJIS.map((e) => (
                    <button
                      key={e}
                      onClick={() => setAvatar(e)}
                      className={`size-9 sm:size-10 rounded text-xl flex items-center justify-center border transition-colors ${
                        avatar === e
                          ? "border-dota-gold bg-dota-gold/15"
                          : "border-dota-border hover:border-dota-gold/50"
                      }`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="text-[10px] uppercase tracking-widest py-2 px-3 bg-dota-panel-light hover:bg-dota-border border border-dota-border rounded"
                  >
                    {uploading ? tr("settings.uploading") : tr("settings.upload")}
                  </button>
                  {avatar ? (
                    <button
                      onClick={() => setAvatar(undefined)}
                      className="text-[10px] uppercase tracking-widest py-2 px-3 text-stone-400 hover:text-red-400 border border-dota-border rounded"
                    >
                      {tr("common.clear")}
                    </button>
                  ) : null}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onFile}
                />
              </div>

              <div className="flex justify-end">
                <button
                  disabled={uploading}
                  onClick={() => {
                    saveProfile();
                    onClose();
                  }}
                  className="px-5 py-2 text-xs uppercase tracking-widest font-display bg-dota-gold/15 hover:bg-dota-gold/25 border border-dota-gold/50 text-dota-gold rounded"
                >
                  {tr("settings.saveProfile")}
                </button>
              </div>
            </div>
          ) : null}

          {tab === "appearance" ? (
            <div className="flex flex-col gap-6">
              <ThemeGroup
                label={tr("settings.darkThemes")}
                themes={DARK_THEMES}
                current={state.settings.theme}
              />
              <ThemeGroup
                label={tr("settings.lightThemes")}
                themes={LIGHT_THEMES}
                current={state.settings.theme}
              />

              <div>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
                  {tr("settings.font")}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {FONT_OPTIONS.map((f) => {
                    const on = (state.settings.font ?? "cinzel") === f.id;
                    return (
                      <button
                        key={f.id}
                        onClick={() => aegis.setFont(f.id as FontName)}
                        data-font={f.id}
                        className={`p-3 rounded border text-left transition-all ${
                          on
                            ? "border-dota-gold bg-dota-gold/10"
                            : "border-dota-border hover:border-dota-gold/40"
                        }`}
                      >
                        <p className="text-base" style={{ fontFamily: "var(--font-heading)" }}>
                          {f.label}
                        </p>
                        <p
                          className="text-xs text-muted-foreground"
                          style={{ fontFamily: "var(--font-body)" }}
                        >
                          {tr("settings.fontSample", { hint: tr(`font.${f.id}` as MessageKey) })}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "audio" ? (
            <div className="flex flex-col gap-3">
              <ToggleRow
                label={tr("settings.sound")}
                hint={tr("settings.soundHint")}
                value={state.settings.sound}
                onChange={(v) => aegis.setSettings({ sound: v })}
              />
              <ToggleRow
                label={tr("settings.haptics")}
                hint={tr("settings.hapticsHint")}
                value={state.settings.haptics}
                onChange={(v) => aegis.setSettings({ haptics: v })}
              />
            </div>
          ) : null}

          {tab === "language" ? <LanguageSection /> : null}
        </div>
      </div>
      <DeleteAccountDialog
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onDeleted={async () => {
          setDeleteOpen(false);
          onClose();
          await queryClient.cancelQueries();
          queryClient.clear();
          navigate({ to: "/auth", replace: true });
        }}
      />
    </Modal>
  );
}

const DELETE_WORD = "DELETE";

function DeleteAccountDialog({
  open,
  onCancel,
  onDeleted,
}: {
  open: boolean;
  onCancel: () => void;
  onDeleted: () => void | Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  useEffect(() => {
    if (open) setTyped("");
  }, [open]);

  async function confirm() {
    if (typed !== DELETE_WORD || busy) return;
    setBusy(true);
    try {
      await deleteAccount();
      toast.success(t("settings.deleted"));
      await onDeleted();
    } catch (err) {
      toast.error(t("settings.deleteFailed"), {
        description: err instanceof Error ? err.message : t("common.tryAgain"),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onCancel();
      }}
      label={t("settings.deleteAccount")}
      overlayClassName="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
      className="bg-dota-panel border-2 border-red-900/70 rounded-lg w-full max-w-md p-5 outline-none"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
        className="flex flex-col gap-4"
      >
        <h4 className="font-display text-red-400 uppercase tracking-widest">
          {t("settings.deleteAccount")}
        </h4>
        <p className="text-sm text-stone-300">{t("settings.deleteWarning")}</p>
        <label className="flex flex-col gap-1 text-xs text-stone-400">
          <span>
            {fill(t("settings.typeToConfirm"), {
              word: <strong className="text-red-400 font-mono">{DELETE_WORD}</strong>,
            })}
          </span>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            aria-label={t("settings.typeToConfirm", { word: DELETE_WORD })}
            className="aegis-input font-mono"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-[11px] uppercase tracking-widest font-display border border-dota-border rounded text-stone-400 hover:text-stone-200"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={typed !== DELETE_WORD || busy}
            className="px-4 py-2 text-[11px] uppercase tracking-widest font-display border border-red-800 rounded text-red-300 bg-red-950/40 hover:bg-red-900/50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? t("settings.deleting") : t("settings.deleteForever")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ThemeGroup({
  label,
  themes,
  current,
}: {
  label: string;
  themes: ThemeName[];
  current: ThemeName;
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">{label}</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {themes.map((t) => (
          <button
            key={t}
            onClick={() => aegis.setTheme(t)}
            className={`p-4 rounded border transition-all ${
              current === t
                ? "border-dota-gold bg-dota-gold/10"
                : "border-dota-border hover:border-dota-gold/40"
            }`}
          >
            <div
              data-theme={t}
              className="h-10 rounded mb-2"
              style={{ background: "linear-gradient(135deg, var(--dota-bg), var(--dota-gold))" }}
            />
            <p className="text-[11px] uppercase tracking-widest font-display text-foreground">
              {t}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 p-3 bg-dota-bg/40 border border-dota-border rounded cursor-pointer">
      <span>
        <span className="block text-sm text-stone-200">{label}</span>
        {hint ? <span className="block text-[11px] text-stone-400">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-dota-gold size-5"
      />
    </label>
  );
}

export function SettingsButton({ onClick }: { onClick: () => void; sundayDot?: boolean }) {
  const { t } = useT();
  return (
    <button
      onClick={onClick}
      title={t("settings.title")}
      aria-label={t("settings.title")}
      className="relative size-10 rounded-lg border border-dota-border bg-dota-panel/60 hover:bg-dota-panel hover:border-dota-gold/40 grid place-items-center transition-colors"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-stone-300"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </button>
  );
}
