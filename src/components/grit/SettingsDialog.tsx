import { useEffect, useRef, useState } from "react";
import { download, exportJson, habitsCsv } from "@/lib/grit/export";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { grit, disconnectCloud, todayKey, useGrit } from "@/lib/grit/store";
import { deleteAccount } from "@/lib/grit/cloud";
import { isImageSrc, uploadImageFile } from "@/lib/grit/images";
import { Modal } from "./Modal";
import { RemindersSection } from "./RemindersSection";
import { chooseLang, fill, useT } from "@/lib/i18n/react";
import { LANGS, type MessageKey } from "@/lib/i18n";
import { ConnectedApps } from "./ConnectedApps";
import { loadExtraFonts } from "@/lib/fonts";
import {
  DARK_THEMES,
  FONT_OPTIONS,
  LIGHT_THEMES,
  fontOrDefault,
  themeOrDefault,
  type ThemeName,
} from "@/lib/grit/types";

const EMOJIS = ["🛡️", "⚔️", "🏹", "🔥", "🐉", "🦉", "📖", "🌙"];

type Tab = "profile" | "appearance" | "alerts" | "apps";

const TAB_LABEL: Record<Tab, MessageKey> = {
  profile: "settings.tab.profile",
  appearance: "settings.tab.appearance",
  alerts: "settings.tab.alerts",
  apps: "settings.tab.apps",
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
  const state = useGrit();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [name, setName] = useState(state.hero.name);
  const [avatar, setAvatar] = useState(state.hero.avatar);
  const fileRef = useRef<HTMLInputElement>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t: tr, lang } = useT();
  const theme = themeOrDefault(state.settings.theme);
  const profileDirty = name !== state.hero.name || avatar !== state.hero.avatar;

  // Re-read the hero every time the dialog opens so a synced update is never overwritten
  // by values captured at first mount.
  useEffect(() => {
    if (!open) return;
    const hero = grit.getState().hero;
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
    grit.setHero({ name: name.trim() || tr("settings.heroDefault"), avatar });
  }

  return (
    <Modal
      open
      onClose={onClose}
      label={tr("settings.title")}
      overlayClassName="fixed inset-0 z-[55] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      className="bg-grit-panel border-2 border-grit-gold/60 rounded-lg shadow-[0_0_40px_-10px_#C2A676] w-full max-w-2xl my-8 overflow-hidden outline-none"
    >
      <div>
        <header className="flex items-center justify-between border-b border-grit-border px-5 py-3">
          <h3 className="font-display text-lg text-grit-gold uppercase tracking-widest">
            {tr("settings.title")}
          </h3>
          <button
            onClick={onClose}
            className="grit-touch grid place-items-center text-stone-400 hover:text-stone-200 text-lg leading-none"
            aria-label={tr("common.close")}
          >
            ✕
          </button>
        </header>

        <nav className="flex border-b border-grit-border bg-grit-bg/40">
          {(["profile", "appearance", "alerts", "apps"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`flex-1 min-w-0 px-2 py-3 text-xs sm:text-sm transition-colors ${
                tab === t
                  ? "text-grit-gold border-b-2 border-grit-gold bg-grit-panel/50"
                  : "text-stone-400 hover:text-stone-200"
              }`}
            >
              {tr(TAB_LABEL[t])}
            </button>
          ))}
        </nav>

        <div className="p-4 sm:p-6 max-h-[70vh] overflow-y-auto">
          {tab === "profile" ? (
            <div className="flex flex-col gap-7">
              <Section title={tr("settings.hero")}>
                <div className="flex items-start gap-4">
                  <div className="size-20 rounded-lg border-2 border-grit-gold/60 bg-grit-bg grid place-items-center overflow-hidden shrink-0">
                    {isImageSrc(avatar) ? (
                      <img
                        src={avatar}
                        alt={tr("settings.avatar")}
                        className="size-full object-cover"
                      />
                    ) : avatar ? (
                      <span className="text-4xl">{avatar}</span>
                    ) : (
                      <span className="font-display text-3xl text-grit-gold">
                        {(name || "?").slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-3">
                    <div className="grit-field">
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="grit-input"
                        aria-label={tr("settings.heroName")}
                        placeholder=" "
                        maxLength={60}
                      />
                      <span className="grit-label">{tr("settings.heroName")}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {EMOJIS.map((e) => (
                        <button
                          key={e}
                          type="button"
                          onClick={() => setAvatar(e)}
                          aria-pressed={avatar === e}
                          className={`size-9 rounded text-lg grid place-items-center border transition-colors ${
                            avatar === e
                              ? "border-grit-gold bg-grit-gold/15"
                              : "border-grit-border hover:border-grit-gold/50"
                          }`}
                        >
                          {e}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                        className="h-9 px-3 text-xs rounded border border-grit-border text-stone-300 hover:text-grit-gold hover:border-grit-gold/50"
                      >
                        {uploading ? tr("settings.uploading") : tr("settings.upload")}
                      </button>
                      {avatar ? (
                        <button
                          type="button"
                          onClick={() => setAvatar(undefined)}
                          className="h-9 px-2 text-xs text-stone-400 hover:text-red-400"
                        >
                          {tr("settings.removePhoto")}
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
                </div>
                <div className="flex justify-end">
                  <button
                    disabled={uploading || !profileDirty}
                    onClick={() => {
                      saveProfile();
                      onClose();
                    }}
                    className="min-h-10 px-5 text-xs uppercase tracking-widest font-display bg-grit-gold/15 hover:bg-grit-gold/25 border border-grit-gold/50 text-grit-gold rounded disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {tr("settings.saveProfile")}
                  </button>
                </div>
              </Section>

              <Section title={tr("lang.choose")}>
                <div
                  role="radiogroup"
                  aria-label={tr("lang.choose")}
                  className="grid grid-cols-3 gap-2"
                >
                  {LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      role="radio"
                      aria-checked={lang === l.code}
                      onClick={() => chooseLang(l.code)}
                      className={`min-h-10 px-2 rounded border text-sm transition-colors ${
                        lang === l.code
                          ? "border-grit-gold bg-grit-gold/10 text-grit-gold"
                          : "border-grit-border text-stone-300 hover:border-grit-gold/50"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </Section>

              <Section title={tr("settings.account")}>
                <div className="flex items-center gap-3">
                  <p className="flex-1 min-w-0 truncate text-sm text-stone-300">
                    {accountEmail ?? "…"}
                  </p>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="shrink-0 min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-grit-border rounded text-stone-300 hover:text-grit-gold hover:border-grit-gold/50 transition-colors"
                  >
                    {tr("settings.signOut")}
                  </button>
                </div>
                <div className="flex flex-col gap-2 rounded border border-grit-border/70 p-3">
                  <div>
                    <p className="text-sm text-stone-200">{tr("export.title")}</p>
                    <p className="text-xs text-stone-400 mt-0.5">{tr("export.hint")}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const day = todayKey();
                        download(
                          `grit-${day}.json`,
                          exportJson(grit.getState()),
                          "application/json",
                        );
                      }}
                      className="min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-grit-border rounded text-stone-300 hover:text-grit-gold hover:border-grit-gold/50 transition-colors"
                    >
                      {tr("export.json")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const day = todayKey();
                        download(`grit-habits-${day}.csv`, habitsCsv(grit.getState()), "text/csv");
                      }}
                      className="min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-grit-border rounded text-stone-300 hover:text-grit-gold hover:border-grit-gold/50 transition-colors"
                    >
                      {tr("export.csv")}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    grit.setSettings({ tourSeen: false });
                    onClose();
                  }}
                  className="self-start text-sm text-stone-400 underline-offset-4 hover:text-grit-gold hover:underline"
                >
                  {tr("settings.showTour")}
                </button>
              </Section>

              <section className="mt-2 p-4 border border-red-900/50 rounded-lg flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm text-red-400">{tr("settings.danger")}</h4>
                  <p className="text-xs text-stone-400 mt-0.5">{tr("settings.dangerHint")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="shrink-0 min-h-10 px-4 text-xs uppercase tracking-widest font-display border border-red-900/60 rounded text-red-400 hover:bg-red-950/40 transition-colors"
                >
                  {tr("settings.deleteAccount")}
                </button>
              </section>
            </div>
          ) : null}

          {tab === "appearance" ? (
            <div className="flex flex-col gap-7">
              <Section title={tr("settings.theme")}>
                <ThemeGroup label={tr("settings.dark")} themes={DARK_THEMES} current={theme} />
                <ThemeGroup label={tr("settings.light")} themes={LIGHT_THEMES} current={theme} />
              </Section>
              <Section title={tr("settings.font")}>
                <FontPreviewLoader />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FONT_OPTIONS.map((f) => {
                    const on = fontOrDefault(state.settings.font) === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => grit.setFont(f.id)}
                        data-font={f.id}
                        aria-pressed={on}
                        className={`p-3 rounded border text-left flex items-center gap-3 transition-colors ${
                          on
                            ? "border-grit-gold bg-grit-gold/10"
                            : "border-grit-border hover:border-grit-gold/40"
                        }`}
                      >
                        <span
                          className="w-10 shrink-0 text-center text-2xl leading-none text-grit-gold"
                          style={{ fontFamily: "var(--font-heading)" }}
                          aria-hidden
                        >
                          Aa
                        </span>
                        <span className="min-w-0">
                          <span
                            className="block text-sm text-stone-100"
                            style={{ fontFamily: "var(--font-heading)" }}
                          >
                            {f.label}
                          </span>
                          <span
                            className="block text-xs text-stone-400"
                            style={{ fontFamily: "var(--font-body)" }}
                          >
                            {tr(`font.${f.id}` as MessageKey)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Section>
            </div>
          ) : null}

          {tab === "apps" ? <ConnectedApps /> : null}

          {tab === "alerts" ? (
            <div className="flex flex-col gap-7">
              <RemindersSection />
              <Section title={tr("settings.sound.title")}>
                <ToggleRow
                  label={tr("settings.sound")}
                  hint={tr("settings.soundHint")}
                  value={state.settings.sound}
                  onChange={(v) => grit.setSettings({ sound: v })}
                />
                <ToggleRow
                  label={tr("settings.haptics")}
                  hint={tr("settings.hapticsHint")}
                  value={state.settings.haptics}
                  onChange={(v) => grit.setSettings({ haptics: v })}
                />
              </Section>
            </div>
          ) : null}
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
      className="bg-grit-panel border-2 border-red-900/70 rounded-lg w-full max-w-md p-5 outline-none"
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
            className="grit-input font-mono"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-[11px] uppercase tracking-widest font-display border border-grit-border rounded text-stone-400 hover:text-stone-200"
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
  const { t } = useT();
  return (
    <div>
      <p className="text-xs text-stone-400 mb-2">{label}</p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {themes.map((th) => (
          <button
            key={th}
            type="button"
            onClick={() => grit.setTheme(th)}
            aria-pressed={current === th}
            className={`p-1.5 rounded border text-left transition-colors ${
              current === th
                ? "border-grit-gold bg-grit-gold/10"
                : "border-grit-border hover:border-grit-gold/40"
            }`}
          >
            {/* A miniature of the app in this theme: page, panel, accent bar, attribute dots. */}
            <span
              data-theme={th}
              aria-hidden
              className="block h-14 rounded border p-1.5"
              style={{ background: "var(--grit-bg)", borderColor: "var(--grit-border)" }}
            >
              <span
                className="flex h-full flex-col justify-between rounded-sm p-1.5"
                style={{ background: "var(--grit-panel)" }}
              >
                <span
                  className="block h-1.5 w-2/3 rounded-full"
                  style={{ background: "var(--grit-gold)" }}
                />
                <span className="flex gap-1">
                  {(["str", "agi", "int", "vit", "cha"] as const).map((a) => (
                    <span
                      key={a}
                      className="size-1.5 rounded-full"
                      style={{ background: `var(--${a})` }}
                    />
                  ))}
                </span>
              </span>
            </span>
            <span className="block mt-1.5 px-0.5 text-xs text-stone-200">
              {t(`theme.${th}` as MessageKey)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The font picker previews every pairing, so fetch the fonts the default doesn't use. */
function FontPreviewLoader() {
  useEffect(() => loadExtraFonts(), []);
  return null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h4 className="font-display text-base text-white">{title}</h4>
      {children}
    </section>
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
    <label className="flex items-center justify-between gap-4 p-3 bg-grit-bg/40 border border-grit-border rounded cursor-pointer">
      <span>
        <span className="block text-sm text-stone-200">{label}</span>
        {hint ? <span className="block text-[11px] text-stone-400">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-grit-gold size-5"
      />
    </label>
  );
}
