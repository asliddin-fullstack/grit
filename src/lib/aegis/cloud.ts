// Cloud sync for the single per-user `hero_state` row.
//
// - Saves go through the `save_hero_state(p_state, p_expected_version)` RPC (compare-and-swap).
//   On `version_conflict` the remote row wins: it replaces local state, the user sees
//   "Updated from another device", and the local edit pending at that moment is dropped.
// - Every local change is mirrored to localStorage `aegis.os.v2.<uid>` as
//   `{ state, version, dirty }`, where `version` is the server version the state is based on.
//   If the page closes before a save lands, the next load uploads the dirty cache when its
//   base version still equals the remote version (otherwise the remote wins, as above).
// - Network failures switch to the cache + "offline" status and retry with backoff (2s → 60s).
//
// Dependency direction: store.ts imports this module (never the reverse). The store registers
// an adapter so this module can read and replace state without importing it.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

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
export const LEGACY_KEYS = ["aegis.os.v2", "aegis.os.v1"] as const;
export const cacheKey = (uid: string) => `aegis.os.v2.${uid}`;
export const CONFLICT_MESSAGE = "Updated from another device";

interface CacheEntry {
  state: unknown;
  version: number | null;
  dirty: boolean;
  savedAt: number;
}

type RemoteRow = { state: unknown; version: number };
type FetchResult = { ok: true; row: RemoteRow | null } | { ok: false; network: boolean };
type RpcError = { message: string; code?: string | null };

let adapter: CloudAdapter | null = null;
let current: CloudSession | null = null;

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

function readCache(uid: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry>;
    if (!parsed || typeof parsed !== "object" || parsed.state === undefined) return null;
    return {
      state: parsed.state,
      version: typeof parsed.version === "number" ? parsed.version : null,
      dirty: parsed.dirty === true,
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

// ---- Session (one per connected user) -----------------------------------------------------
class CloudSession {
  /** Server version the local state is based on; null = unknown (never reached the server). */
  version: number | null = null;
  /** Local state has changes the server has not confirmed. */
  dirty = false;
  /** Local state has been loaded (from cache, legacy data or the server). */
  ready = false;
  closed = false;
  paused = false;
  retrying = false;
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
    try {
      const entry: CacheEntry = {
        state,
        version: this.version,
        dirty: this.dirty,
        savedAt: Date.now(),
      };
      localStorage.setItem(cacheKey(this.uid), JSON.stringify(entry));
    } catch {
      /* quota exceeded or storage disabled: the cloud copy is still the source of truth */
    }
  }

  loadCache(): boolean {
    const cache = readCache(this.uid);
    if (!cache) return false;
    adapter?.replace(cache.state);
    this.version = cache.version;
    this.dirty = cache.dirty;
    this.ready = true;
    return true;
  }

  async connect(): Promise<void> {
    this.status("saving");
    const res = await fetchRemote(this.uid);
    if (!this.active) return;
    if (res.ok) {
      this.loadCache();
      await this.reconcile(res.row);
      return;
    }
    if (!this.loadCache()) {
      adapter?.replace(adapter.legacy());
      this.ready = true;
    }
    this.enterRetry(res.network);
  }

  /** Bring local and remote together after a successful fetch. */
  private async reconcile(row: RemoteRow | null): Promise<void> {
    if (!this.active) return;
    const remoteVersion = row?.version ?? 0;
    if (!row || isEmptyState(row.state)) {
      // First sign-in (or an empty row): upload what this browser has.
      if (!this.ready) adapter?.replace(adapter.legacy());
      this.ready = true;
      this.version = remoteVersion;
      this.dirty = true;
      this.writeCache();
      await this.flush();
      return;
    }
    if (this.ready && this.dirty && this.version === remoteVersion) {
      await this.flush();
      return;
    }
    const lostLocalEdits = this.ready && this.dirty;
    adapter?.replace(row.state);
    this.ready = true;
    this.version = remoteVersion;
    this.dirty = false;
    this.writeCache();
    this.status("saved");
    if (lostLocalEdits) toast(CONFLICT_MESSAGE);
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

  /** Save now (no debounce). The RPC request is issued synchronously. */
  flush(): Promise<void> {
    this.clearSaveTimer();
    if (this.inFlight) {
      this.again = true;
      return this.inFlight;
    }
    if (!this.ready || !this.dirty || this.retrying || this.version === null) {
      return Promise.resolve();
    }
    const snapshot = this.stateNow();
    const expected = this.version;
    this.status("saving");
    let request: PromiseLike<{ data: unknown; error: RpcError | null }>;
    try {
      request = supabase.rpc("save_hero_state", {
        p_state: JSON.parse(JSON.stringify(snapshot ?? {})) as Json,
        p_expected_version: expected,
      });
    } catch (err) {
      request = Promise.resolve({ data: null, error: { message: String(err), code: "" } });
    }
    const run = (async () => {
      let result: { data: unknown; error: RpcError | null };
      try {
        result = await request;
      } catch (err) {
        result = { data: null, error: { message: String(err), code: "" } };
      }
      if (!result.error) {
        this.version = Number(result.data);
        if (this.stateNow() === snapshot) this.dirty = false;
        this.writeCache();
        this.status(this.dirty ? "saving" : "saved");
        return;
      }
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
        if (this.dirty) void this.flush();
      }
    });
    return this.inFlight;
  }

  /** Flush a pending (debounced) save right away, e.g. when the page is being hidden. */
  flushPending() {
    if (this.saveTimer || (this.dirty && !this.inFlight)) void this.flush();
  }

  private async resolveConflict() {
    const res = await fetchRemote(this.uid);
    if (!res.ok) {
      this.enterRetry(res.network);
      return;
    }
    if (!res.row) {
      // Row vanished; resync decides what to upload.
      this.enterRetry(false);
      return;
    }
    this.version = res.row.version;
    this.dirty = false;
    if (!this.active) {
      this.writeCache(res.row.state);
      return;
    }
    this.again = false;
    this.clearSaveTimer();
    adapter?.replace(res.row.state);
    this.writeCache();
    this.status("saved");
    toast(CONFLICT_MESSAGE);
  }

  private enterRetry(network: boolean) {
    if (!this.active) return;
    this.retrying = true;
    this.clearSaveTimer();
    this.status(network ? "offline" : "error");
    this.scheduleRetry();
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
    if (!this.retrying || !this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.resync();
  }

  private async resync() {
    if (!this.active) return;
    const res = await fetchRemote(this.uid);
    if (!this.active) return;
    if (!res.ok) {
      this.status(res.network ? "offline" : "error");
      this.scheduleRetry();
      return;
    }
    this.retrying = false;
    this.retryDelay = RETRY_MIN_MS;
    await this.reconcile(res.row);
  }

  pause() {
    this.paused = true;
    this.clearSaveTimer();
  }

  resume() {
    this.paused = false;
    if (this.dirty) this.onLocalChange();
  }

  close(flush: boolean) {
    if (this.closed) return;
    if (flush && this.ready) this.finalState = adapter?.getState();
    this.closed = true;
    this.clearSaveTimer();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (flush && this.ready && this.dirty) {
      this.writeCache();
      this.retrying = false;
      void this.flush();
    }
  }
}

// ---- Lifecycle ---------------------------------------------------------------------------
let lifecycleAttached = false;

function attachLifecycle() {
  if (lifecycleAttached || typeof window === "undefined") return;
  lifecycleAttached = true;
  // supabase-js RPCs can't use fetch keepalive, so on hide we flush immediately and rely on
  // the dirty localStorage mirror (uploaded on next load) if the request doesn't make it.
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

/** Stop syncing (flushing a pending save unless `flush: false`) and reset to default state. */
export function disconnectCloud(opts: { flush?: boolean } = {}) {
  const session = current;
  current = null;
  session?.close(opts.flush !== false);
  adapter?.reset();
  setStatus("saved");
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
  try {
    localStorage.removeItem(cacheKey(uid));
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
  } catch {
    /* storage disabled */
  }
  if (current === session) disconnectCloud({ flush: false });
  await supabase.auth.signOut({ scope: "local" });
}
