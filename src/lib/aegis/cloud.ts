// Cloud sync for the single per-user `hero_state` row.
//
// - Saves go through the `save_hero_state(p_state, p_expected_version)` RPC (compare-and-swap).
//   Every saved state carries a client nonce `__saveId`. Nonces of saves whose response has
//   not been seen are kept in `pending`, recently confirmed ones in `confirmed` (memory +
//   cache). A remote row carrying one of those nonces is our own write (e.g. the response was
//   lost when the tab closed), never a conflict. Saves are never sent with a guessed version.
// - On a real `version_conflict` the remote row wins: it replaces local state, the user sees
//   CONFLICT_MESSAGE, and the local edit pending at that moment is dropped (accepted trade-off).
// - Every local change is mirrored to localStorage `grit.v1.<uid>` (read from the pre-rebrand
//   `aegis.os.v2.<uid>` if missing) as
//   `{ state, version, dirty, pending }`, where `version` is the server version the state is
//   based on. On next load a dirty cache is uploaded when its base version equals the remote
//   version, or when the remote row is one of our pending saves.
// - Network failures switch to the cache + "offline" status and retry with backoff (2s → 60s);
//   the backoff only resets after a successful save or load.
// - On `pagehide` / `visibilitychange=hidden` with nothing in flight, the latest state is sent
//   with a raw `fetch(..., { keepalive: true })` at the known version (supabase-js builders
//   are lazy and await the session first, so they can't be relied on while the page unloads).
//   Bodies over the keepalive limit fall back to the normal RPC. If a save is already in
//   flight nothing extra is sent: the dirty cache (state, base version, pending ids) is written
//   synchronously, the follow-up save runs if the page survives, and otherwise the next load
//   recovers it.
//
// Dependency direction: store.ts imports this module (never the reverse). The store registers
// an adapter so this module can read and replace state without importing it.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { tNow } from "@/lib/i18n";

export type SyncStatus = "saved" | "saving" | "offline" | "error";

export interface CloudAdapter {
  getState(): unknown;
  /** Replace in-memory state (shape-checked) and notify subscribers, without triggering a save. */
  replace(raw: unknown): void;
  /** Browser data from before cloud sync (legacy keys) or the default hero. */
  legacy(): unknown;
  /** Reset to the signed-out default state. */
  reset(): void;
}

export const DEBOUNCE_MS = 1000;
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 60_000;
/** Browsers cap the total in-flight keepalive body size at 64 KiB; stay below it. */
export const KEEPALIVE_MAX_BYTES = 60_000;
const MAX_PENDING = 10;
const MAX_CONFIRMED = 20;
export const SAVE_ID_FIELD = "__saveId";
export const LEGACY_KEYS = ["aegis.os.v2", "aegis.os.v1"] as const;
export const cacheKey = (uid: string) => `grit.v1.${uid}`;
/** Pre-rebrand cache key: read as a fallback, removed on the next write. */
export const oldCacheKey = (uid: string) => `aegis.os.v2.${uid}`;
/** English text of the conflict toast; the toast itself shows `sync.conflict` in the UI language. */
export const CONFLICT_MESSAGE =
  "Updated from another device — your unsaved changes on this device were replaced.";

interface CacheEntry {
  state: unknown;
  version: number | null;
  dirty: boolean;
  pending: string[];
  confirmed: string[];
  savedAt: number;
}

type RemoteRow = { state: unknown; version: number };
type FetchResult = { ok: true; row: RemoteRow | null } | { ok: false; network: boolean };
type RpcError = { message: string; code?: string | null };
type SaveResult = { data: unknown; error: RpcError | null };

let adapter: CloudAdapter | null = null;
let current: CloudSession | null = null;

// ---- Auth snapshot (needed synchronously for keepalive saves and session isolation) -------
let authUser: { id: string; token: string } | null = null;

function setAuth(session: { access_token?: string; user?: { id: string } | null } | null) {
  authUser =
    session?.access_token && session.user?.id
      ? { id: session.user.id, token: session.access_token }
      : null;
}

async function refreshAuth() {
  try {
    const { data } = await supabase.auth.getSession();
    setAuth(data.session);
  } catch {
    /* keep the last known session */
  }
}

// ---- Status store ------------------------------------------------------------------------
let status: SyncStatus = "saved";
const statusListeners = new Set<() => void>();

function setStatus(next: SyncStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((l) => l());
}

export function getSyncStatus(): SyncStatus {
  return status;
}

function subscribeStatus(l: () => void) {
  statusListeners.add(l);
  return () => {
    statusListeners.delete(l);
  };
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeStatus, getSyncStatus, () => "saved" as const);
}

export function getCloudUserId(): string | null {
  return current && !current.closed ? current.uid : null;
}

// ---- Helpers -----------------------------------------------------------------------------
function isNetworkError(error: RpcError): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  // postgrest-js reports fetch failures with an empty code and the TypeError text.
  return (
    !error.code || /failed to fetch|fetch failed|networkerror|load failed/i.test(error.message)
  );
}

function randomId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function saveIdOf(state: unknown): string | null {
  if (!state || typeof state !== "object") return null;
  const id = (state as Record<string, unknown>)[SAVE_ID_FIELD];
  return typeof id === "string" ? id : null;
}

/** Remote state without sync metadata. */
function stripMeta(state: unknown): unknown {
  if (!state || typeof state !== "object" || !(SAVE_ID_FIELD in state)) return state;
  const copy = { ...(state as Record<string, unknown>) };
  delete copy[SAVE_ID_FIELD];
  return copy;
}

function removeKey(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage disabled */
  }
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function readCache(uid: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid)) ?? localStorage.getItem(oldCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry>;
    if (!parsed || typeof parsed !== "object" || parsed.state === undefined) return null;
    return {
      state: parsed.state,
      version: typeof parsed.version === "number" ? parsed.version : null,
      dirty: parsed.dirty === true,
      pending: stringList(parsed.pending),
      confirmed: stringList(parsed.confirmed),
      savedAt: parsed.savedAt ?? 0,
    };
  } catch {
    return null;
  }
}

function isEmptyState(state: unknown): boolean {
  return !state || typeof state !== "object" || Object.keys(state as object).length === 0;
}

async function fetchRemote(uid: string): Promise<FetchResult> {
  try {
    const { data, error } = await supabase
      .from("hero_state")
      .select("state, version")
      .eq("user_id", uid)
      .maybeSingle();
    if (error) return { ok: false, network: isNetworkError(error) };
    if (!data) return { ok: true, row: null };
    return { ok: true, row: { state: data.state, version: Number(data.version ?? 0) } };
  } catch {
    return { ok: false, network: true };
  }
}

async function settle(request: PromiseLike<SaveResult>): Promise<SaveResult> {
  try {
    return await request;
  } catch (err) {
    return { data: null, error: { message: String(err), code: "" } };
  }
}

function rpcSave(p_state: Record<string, unknown>, expected: number): PromiseLike<SaveResult> {
  try {
    // The builder is lazy: the HTTP request starts when this is awaited (after getSession()).
    return supabase.rpc("save_hero_state", {
      p_state: p_state as Json,
      p_expected_version: expected,
    });
  } catch (err) {
    return Promise.resolve({ data: null, error: { message: String(err), code: "" } });
  }
}

/**
 * Same RPC as a raw keepalive fetch, started synchronously so it survives page unload.
 * Returns null when it can't be used (no token, missing config, or body over the limit).
 */
function keepaliveSave(
  p_state: Record<string, unknown>,
  expected: number,
  token: string,
): Promise<SaveResult> | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key || typeof fetch !== "function") return null;
  const body = JSON.stringify({ p_state, p_expected_version: expected });
  if (new TextEncoder().encode(body).length > KEEPALIVE_MAX_BYTES) return null;
  try {
    return fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/save_hero_state`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body,
    }).then(
      async (res): Promise<SaveResult> => {
        const payload = (await res.json().catch(() => null)) as unknown;
        if (res.ok) return { data: payload, error: null };
        const err = (payload ?? {}) as { message?: string; code?: string };
        return {
          data: null,
          error: {
            message: err.message ?? `HTTP ${res.status}`,
            code: err.code ?? String(res.status),
          },
        };
      },
      (err: unknown): SaveResult => ({ data: null, error: { message: String(err), code: "" } }),
    );
  } catch {
    return null;
  }
}

// ---- Session (one per connected user) -----------------------------------------------------
class CloudSession {
  /** Server version the local state is based on; null = unknown (never reached the server). */
  version: number | null = null;
  /** Local state has changes the server has not confirmed. */
  dirty = false;
  /** Local state has been loaded (from cache, legacy data or the server). */
  ready = false;
  closed = false;
  /** Closed without a final flush (or cache removed): never write the cache again. */
  private discarded = false;
  paused = false;
  retrying = false;
  /** Nonces of saves sent whose success response has not been processed. */
  private pending: string[] = [];
  /** Nonces of our recently confirmed saves (a row carrying one is still our own state). */
  private confirmed: string[] = [];
  /** Result of the most recent primary save (used by the close-flush). */
  private lastResult: "ok" | "failed" | null = null;
  private usedLegacy = false;
  private finalState: unknown = undefined;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RETRY_MIN_MS;
  inFlight: Promise<void> | null = null;
  private again = false;

  constructor(readonly uid: string) {}

  private get active() {
    return current === this && !this.closed;
  }

  private stateNow(): unknown {
    return this.closed ? this.finalState : adapter?.getState();
  }

  private status(next: SyncStatus) {
    if (this.active) setStatus(next);
  }

  writeCache(state: unknown = this.stateNow()) {
    if (this.discarded || state === undefined) return;
    try {
      const entry: CacheEntry = {
        state,
        version: this.version,
        dirty: this.dirty,
        pending: this.pending,
        confirmed: this.confirmed,
        savedAt: Date.now(),
      };
      localStorage.setItem(cacheKey(this.uid), JSON.stringify(entry));
      removeKey(oldCacheKey(this.uid));
    } catch {
      /* quota exceeded or storage disabled: the cloud copy is still the source of truth */
    }
  }

  private loadCache(): boolean {
    const cache = readCache(this.uid);
    if (!cache) return false;
    adapter?.replace(cache.state);
    this.version = cache.version;
    this.dirty = cache.dirty;
    this.pending = cache.pending;
    this.confirmed = cache.confirmed;
    this.ready = true;
    return true;
  }

  private useLegacy() {
    adapter?.replace(adapter.legacy());
    this.usedLegacy = true;
    this.ready = true;
  }

  async connect(): Promise<void> {
    this.status("saving");
    await refreshAuth();
    const res = await fetchRemote(this.uid);
    if (!this.active) return;
    if (res.ok) {
      this.loadCache();
      await this.reconcile(res.row);
      return;
    }
    if (!this.loadCache()) this.useLegacy();
    this.enterRetry(res.network);
  }

  /** The remote row was written by one of our own saves (pending or recently confirmed). */
  private isOurs(row: RemoteRow): boolean {
    const id = saveIdOf(row.state);
    return id !== null && (this.pending.includes(id) || this.confirmed.includes(id));
  }

  private confirm(id: string) {
    const idx = this.pending.indexOf(id);
    // Saves sent before this one are superseded: the server has moved past them.
    if (idx >= 0) this.pending = this.pending.slice(idx + 1);
    if (!this.confirmed.includes(id)) {
      this.confirmed = [...this.confirmed, id].slice(-MAX_CONFIRMED);
    }
  }

  private adoptOwn(row: RemoteRow) {
    const id = saveIdOf(row.state);
    if (id) this.confirm(id);
    this.version = row.version;
    this.writeCache();
  }

  /** Bring local and remote together after a successful fetch. */
  private async reconcile(row: RemoteRow | null): Promise<void> {
    if (!this.active || this.paused) return;
    const remoteVersion = row?.version ?? 0;
    if (!row || isEmptyState(row.state)) {
      // First sign-in (or an empty row): upload what this browser has.
      if (!this.ready) this.useLegacy();
      this.version = remoteVersion;
      this.dirty = true;
      this.writeCache();
      await this.flush();
      return;
    }
    if (this.ready && this.dirty && (this.version === remoteVersion || this.isOurs(row))) {
      if (this.isOurs(row)) this.adoptOwn(row);
      this.version = remoteVersion;
      await this.flush();
      return;
    }
    const lostLocalEdits = this.ready && this.dirty && !this.isOurs(row);
    const ownId = this.isOurs(row) ? saveIdOf(row.state) : null;
    adapter?.replace(stripMeta(row.state));
    this.ready = true;
    this.usedLegacy = false;
    this.version = remoteVersion;
    this.dirty = false;
    this.pending = [];
    this.confirmed = ownId ? [ownId] : [];
    this.retryDelay = RETRY_MIN_MS;
    this.writeCache();
    this.status("saved");
    if (lostLocalEdits) toast(tNow("sync.conflict"));
  }

  onLocalChange() {
    if (!this.active || !this.ready) return;
    this.dirty = true;
    this.writeCache();
    if (this.retrying || this.paused || this.version === null) return;
    this.status("saving");
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, DEBOUNCE_MS);
  }

  private clearSaveTimer() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }

  /**
   * Issue one save request. Refuses if this session is discarded or the signed-in user is not
   * this session's user (a closed session must never write under someone else's token).
   */
  private send(
    snapshot: unknown,
    expected: number,
    keepalive: boolean,
  ): { saveId: string; request: PromiseLike<SaveResult> } | null {
    if (this.discarded || !authUser || authUser.id !== this.uid) return null;
    const saveId = randomId();
    const p_state = {
      ...(JSON.parse(JSON.stringify(snapshot ?? {})) as Record<string, unknown>),
      [SAVE_ID_FIELD]: saveId,
    };
    this.pending = [...this.pending, saveId].slice(-MAX_PENDING);
    this.writeCache();
    const request =
      (keepalive ? keepaliveSave(p_state, expected, authUser.token) : null) ??
      rpcSave(p_state, expected);
    return { saveId, request };
  }

  private onSaved(saveId: string, snapshot: unknown, newVersion: number) {
    this.confirm(saveId);
    this.version = Math.max(this.version ?? 0, newVersion);
    if (this.stateNow() === snapshot) this.dirty = false;
    this.retryDelay = RETRY_MIN_MS;
    this.writeCache();
    this.status(this.dirty ? "saving" : "saved");
    if (!this.dirty && this.usedLegacy) {
      // Legacy browser data now lives in this account; don't let another account import it.
      this.usedLegacy = false;
      for (const k of LEGACY_KEYS) removeKey(k);
    }
  }

  /** Save now (no debounce). With `keepalive`, the request starts synchronously. */
  flush(opts: { keepalive?: boolean } = {}): Promise<void> {
    this.clearSaveTimer();
    if (this.closed || this.paused) return Promise.resolve();
    if (!this.ready || !this.dirty || this.retrying || this.version === null) {
      return Promise.resolve();
    }
    if (this.inFlight) {
      // Never send with a guessed version. Make sure the dirty cache is on disk (the tab may
      // be closing) and save again with the real version once the in-flight response is in.
      this.writeCache();
      this.again = true;
      return this.inFlight;
    }
    const snapshot = this.stateNow();
    const expected = this.version;
    const sent = this.send(snapshot, expected, opts.keepalive ?? false);
    if (!sent) return Promise.resolve();
    this.status("saving");
    this.lastResult = null;
    const run = (async () => {
      const result = await settle(sent.request);
      this.lastResult = result.error ? "failed" : "ok";
      if (this.discarded) return;
      if (!result.error) {
        this.onSaved(sent.saveId, snapshot, Number(result.data));
        return;
      }
      if (this.closed) return;
      if (result.error.message === "version_conflict") {
        await this.resolveConflict();
        return;
      }
      console.error("[aegis] cloud save failed", result.error);
      this.enterRetry(isNetworkError(result.error));
    })();
    this.inFlight = run.finally(() => {
      this.inFlight = null;
      if (this.again) {
        this.again = false;
        if (this.dirty && this.active && !this.paused) void this.flush();
      }
    });
    return this.inFlight;
  }

  /** Page is being hidden or unloaded: send any unsaved state right now. */
  flushPending() {
    if (!this.active || !this.dirty) return;
    void this.flush({ keepalive: true });
  }

  private async resolveConflict() {
    const res = await fetchRemote(this.uid);
    if (!this.active || this.paused) return;
    if (!res.ok) {
      this.enterRetry(res.network);
      return;
    }
    if (!res.row) {
      // Row vanished; resync decides what to upload.
      this.enterRetry(false);
      return;
    }
    if (this.isOurs(res.row)) {
      // One of our own saves landed first (its response was not processed yet).
      this.adoptOwn(res.row);
      if (this.dirty) this.again = true;
      return;
    }
    this.version = res.row.version;
    this.dirty = false;
    this.pending = [];
    this.confirmed = [];
    this.again = false;
    this.clearSaveTimer();
    adapter?.replace(stripMeta(res.row.state));
    this.writeCache();
    this.status("saved");
    toast(tNow("sync.conflict"));
  }

  private enterRetry(network: boolean) {
    if (!this.active) return;
    this.retrying = true;
    this.clearSaveTimer();
    this.status(network ? "offline" : "error");
    if (!this.paused) this.scheduleRetry();
  }

  private scheduleRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, RETRY_MAX_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.resync();
    }, delay);
  }

  retryNow() {
    if (!this.retrying || !this.retryTimer || this.paused) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.resync();
  }

  private async resync() {
    if (!this.active || this.paused) return;
    const res = await fetchRemote(this.uid);
    if (!this.active || this.paused) return;
    if (!res.ok) {
      this.status(res.network ? "offline" : "error");
      this.scheduleRetry();
      return;
    }
    // retryDelay is only reset by a successful save/load, so persistent errors keep backing off.
    this.retrying = false;
    await this.reconcile(res.row);
  }

  pause() {
    this.paused = true;
    this.clearSaveTimer();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  resume() {
    this.paused = false;
    if (this.retrying) this.scheduleRetry();
    else if (this.dirty) this.onLocalChange();
  }

  /**
   * Stop this session. With `flush`, send the unsaved state once (and only once, after any
   * in-flight save has answered, with the real version); with `forget`, remove the cache as
   * soon as nothing unsaved is left in it. Resolves when that final step is done.
   */
  async close(flush: boolean, forget = false): Promise<void> {
    if (this.closed) return;
    if (flush && this.ready) this.finalState = adapter?.getState();
    else this.discarded = true;
    this.closed = true;
    this.again = false;
    this.clearSaveTimer();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.discarded) return;

    const forgetIfClean = () => {
      if (forget && !this.dirty) {
        removeKey(cacheKey(this.uid));
        removeKey(oldCacheKey(this.uid));
        this.discarded = true;
      }
    };
    if (!this.dirty) {
      forgetIfClean();
      return;
    }
    this.writeCache();
    if (this.inFlight) {
      await this.inFlight;
      // A failed/conflicted in-flight save leaves the real version unknown: keep the cache.
      if (this.lastResult !== "ok" || this.discarded) return;
      if (!this.dirty) {
        forgetIfClean();
        return;
      }
    }
    if (this.version === null || this.retrying) return; // keep the dirty cache for next load
    const snapshot = this.finalState;
    const sent = this.send(snapshot, this.version, false);
    if (!sent) return;
    const result = await settle(sent.request);
    if (this.discarded || result.error) return;
    this.onSaved(sent.saveId, snapshot, Number(result.data));
    forgetIfClean();
  }
}

// ---- Lifecycle ---------------------------------------------------------------------------
let lifecycleAttached = false;

function attachLifecycle() {
  if (lifecycleAttached || typeof window === "undefined") return;
  lifecycleAttached = true;
  supabase.auth.onAuthStateChange((_event, session) => setAuth(session));
  window.addEventListener("pagehide", () => current?.flushPending());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") current?.flushPending();
  });
  window.addEventListener("online", () => current?.retryNow());
}

// ---- Public API --------------------------------------------------------------------------
export function registerCloudAdapter(a: CloudAdapter) {
  adapter = a;
}

/** Called by the store after every local state change. */
export function notifyLocalChange() {
  current?.onLocalChange();
}

/**
 * Load the signed-in user's hero. Never throws for network problems: it falls back to the
 * per-user cache (or legacy browser data), reports "offline" and keeps retrying.
 */
export async function connectCloud(userId: string): Promise<void> {
  if (current && !current.closed && current.uid === userId) return;
  if (current) disconnectCloud();
  attachLifecycle();
  const session = new CloudSession(userId);
  current = session;
  await session.connect();
}

/**
 * Stop syncing and reset to the default state. By default a pending save is flushed once.
 * `forget: true` (explicit sign-out) also removes this user's cache once nothing is unsaved.
 */
export function disconnectCloud(opts: { flush?: boolean; forget?: boolean } = {}): Promise<void> {
  const session = current;
  current = null;
  const done = session?.close(opts.flush !== false, opts.forget === true) ?? Promise.resolve();
  adapter?.reset();
  setStatus("saved");
  return done.catch(() => undefined);
}

/** Save immediately if there are unsaved changes. */
export function flushCloud(): Promise<void> {
  return current?.flush() ?? Promise.resolve();
}

/**
 * Permanently delete the signed-in account: remove the user's Storage files, call the
 * `delete_my_account` RPC (cascades hero_state), clear local caches, then sign out.
 * Throws (and leaves the account and sync untouched) if any server step fails.
 */
export async function deleteAccount(): Promise<void> {
  const session = current && !current.closed ? current : null;
  const uid = session?.uid ?? (await supabase.auth.getUser()).data.user?.id;
  if (!uid) throw new Error("Not signed in");
  session?.pause();
  try {
    if (session?.inFlight) await session.inFlight;
    const bucket = supabase.storage.from("images");
    const PAGE = 100;
    const paths: string[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list(uid, { limit: PAGE, offset });
      if (error) throw new Error(`Could not list your images: ${error.message}`);
      const items = data ?? [];
      paths.push(...items.map((f) => `${uid}/${f.name}`));
      if (items.length < PAGE) break;
    }
    if (paths.length > 0) {
      const { error } = await bucket.remove(paths);
      if (error) throw new Error(`Could not delete your images: ${error.message}`);
    }
    const { error } = await supabase.rpc("delete_my_account");
    if (error) throw new Error(`Could not delete your account: ${error.message}`);
  } catch (err) {
    session?.resume();
    throw err;
  }
  if (current === session) disconnectCloud({ flush: false });
  removeKey(cacheKey(uid));
  removeKey(oldCacheKey(uid));
  for (const k of LEGACY_KEYS) removeKey(k);
  await supabase.auth.signOut({ scope: "local" });
}
