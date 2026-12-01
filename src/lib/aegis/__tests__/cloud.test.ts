import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---- Fake Supabase backend --------------------------------------------------------------
type Row = { state: Record<string, unknown>; version: number };
type PgError = { message: string; code: string; details: string | null; hint: string | null };

const NETWORK_ERROR: PgError = {
  message: "TypeError: Failed to fetch",
  code: "",
  details: "",
  hint: "",
};

const h = vi.hoisted(() => {
  const server = {
    row: null as null | { state: Record<string, unknown>; version: number },
    offline: false,
    files: [] as string[],
  };
  const rpc = vi.fn();
  const maybeSingle = vi.fn();
  const list = vi.fn();
  const remove = vi.fn();
  const upload = vi.fn();
  const signOut = vi.fn(async () => ({ error: null }));
  const toast = Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    message: vi.fn(),
  });
  return { server, rpc, maybeSingle, list, remove, upload, signOut, toast };
});

vi.mock("sonner", () => ({ toast: h.toast }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => h.rpc(...args),
    from: (table: string) => ({
      select: (cols: string) => ({
        eq: (col: string, val: string) => ({
          maybeSingle: () => h.maybeSingle(table, cols, col, val),
        }),
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        list: (...a: unknown[]) => h.list(bucket, ...a),
        remove: (...a: unknown[]) => h.remove(bucket, ...a),
        upload: (...a: unknown[]) => h.upload(bucket, ...a),
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `http://localhost:54321/storage/v1/object/public/${bucket}/${path}` },
        }),
      }),
    },
    auth: { signOut: (...a: unknown[]) => h.signOut(...(a as [])) },
  },
}));

function installServer() {
  h.maybeSingle.mockImplementation(async () => {
    if (h.server.offline) return { data: null, error: NETWORK_ERROR };
    return { data: h.server.row ? { ...h.server.row } : null, error: null };
  });
  h.rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
    if (h.server.offline) return { data: null, error: NETWORK_ERROR };
    if (fn === "save_hero_state") {
      const expected = args.p_expected_version as number;
      const current = h.server.row?.version ?? 0;
      if (current !== expected) {
        return {
          data: null,
          error: { message: "version_conflict", code: "P0001", details: null, hint: null },
        };
      }
      h.server.row = {
        state: JSON.parse(JSON.stringify(args.p_state)),
        version: current + 1,
      };
      return { data: current + 1, error: null };
    }
    if (fn === "delete_my_account") {
      h.server.row = null;
      return { data: null, error: null };
    }
    return {
      data: null,
      error: { message: "unknown rpc", code: "42883", details: null, hint: null },
    };
  });
  h.list.mockImplementation(async () => ({
    data: h.server.files.map((name) => ({ name, id: name })),
    error: null,
  }));
  h.remove.mockImplementation(async (_bucket: string, paths: string[]) => {
    h.server.files = h.server.files.filter((f) => !paths.includes(`u-del/${f}`));
    return { data: [], error: null };
  });
}

type StoreModule = typeof import("../store");
type CloudModule = typeof import("../cloud");
let store: StoreModule;
let cloud: CloudModule;

const saveCalls = () => h.rpc.mock.calls.filter((c) => c[0] === "save_hero_state");
const lastSaveArgs = () =>
  saveCalls().at(-1)?.[1] as { p_state: { hero: { name: string } }; p_expected_version: number };
const readCache = (uid: string) =>
  JSON.parse(localStorage.getItem(`aegis.os.v2.${uid}`) ?? "null") as {
    state: { hero: { name: string } };
    version: number;
    dirty: boolean;
  } | null;

function remoteRow(name: string, version: number): Row {
  return { state: { hero: { name, xp: { str: 0, agi: 0, int: 0, vit: 0, cha: 0 } } }, version };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  localStorage.clear();
  h.server.row = null;
  h.server.offline = false;
  h.server.files = [];
  for (const fn of [h.rpc, h.maybeSingle, h.list, h.remove, h.upload, h.signOut, h.toast]) {
    fn.mockClear();
  }
  installServer();
  vi.resetModules();
  store = await import("../store");
  cloud = await import("../cloud");
});

afterEach(() => {
  store.disconnectCloud({ flush: false });
  vi.useRealTimers();
});

describe("cloud sync: versioned saves", () => {
  it("loads remote state and saves with the last known version, then updates it", async () => {
    h.server.row = remoteRow("Remote", 5);
    await store.connectCloud("u1");
    expect(store.aegis.getState().hero.name).toBe("Remote");
    expect(cloud.getSyncStatus()).toBe("saved");

    store.aegis.setHero({ name: "A" });
    expect(cloud.getSyncStatus()).toBe("saving");
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs().p_expected_version).toBe(5);
    expect(lastSaveArgs().p_state.hero.name).toBe("A");
    expect(h.server.row?.version).toBe(6);
    expect(cloud.getSyncStatus()).toBe("saved");
    expect(readCache("u1")).toMatchObject({
      version: 6,
      dirty: false,
      state: { hero: { name: "A" } },
    });

    store.aegis.setHero({ name: "B" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(lastSaveArgs().p_expected_version).toBe(6);
    expect(h.server.row?.version).toBe(7);
  });

  it("debounces: several quick edits produce one save with the latest state", async () => {
    h.server.row = remoteRow("Remote", 1);
    await store.connectCloud("u1");
    store.aegis.setHero({ name: "x1" });
    await vi.advanceTimersByTimeAsync(400);
    store.aegis.setHero({ name: "x2" });
    await vi.advanceTimersByTimeAsync(400);
    store.aegis.setHero({ name: "x3" });
    await vi.advanceTimersByTimeAsync(999);
    expect(saveCalls()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs().p_state.hero.name).toBe("x3");
  });

  it("mirrors every local change to the per-user cache as dirty", async () => {
    h.server.row = remoteRow("Remote", 2);
    await store.connectCloud("u1");
    store.aegis.setHero({ name: "Local" });
    expect(readCache("u1")).toMatchObject({
      version: 2,
      dirty: true,
      state: { hero: { name: "Local" } },
    });
  });

  it("first sign-in with no cloud row uploads legacy browser data with expected version 0", async () => {
    localStorage.setItem("aegis.os.v2", JSON.stringify({ hero: { name: "Legacy" } }));
    await store.connectCloud("u1");
    expect(store.aegis.getState().hero.name).toBe("Legacy");
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs().p_expected_version).toBe(0);
    expect(h.server.row?.version).toBe(1);
    expect((h.server.row?.state as { hero: { name: string } }).hero.name).toBe("Legacy");
  });
});

describe("cloud sync: conflicts", () => {
  it("on version_conflict applies the remote state, toasts, and never overwrites", async () => {
    h.server.row = remoteRow("Mine-base", 5);
    await store.connectCloud("u1");
    // Another device saves first.
    h.server.row = remoteRow("Other device", 6);

    store.aegis.setHero({ name: "Mine" });
    await vi.advanceTimersByTimeAsync(1000);

    expect(saveCalls()).toHaveLength(1); // no retry that could overwrite
    expect(h.server.row).toMatchObject({ version: 6, state: { hero: { name: "Other device" } } });
    expect(store.aegis.getState().hero.name).toBe("Other device");
    expect(h.toast).toHaveBeenCalledWith("Updated from another device");
    expect(cloud.getSyncStatus()).toBe("saved");
    expect(readCache("u1")).toMatchObject({ version: 6, dirty: false });

    await vi.advanceTimersByTimeAsync(5000);
    expect(saveCalls()).toHaveLength(1);

    // The next local edit is based on the fetched version.
    store.aegis.setHero({ name: "After" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(lastSaveArgs().p_expected_version).toBe(6);
    expect(h.server.row?.version).toBe(7);
  });
});

describe("cloud sync: offline cache", () => {
  it("falls back to the cache when the network fails on connect, then retries with backoff", async () => {
    localStorage.setItem(
      "aegis.os.v2.u3",
      JSON.stringify({ state: { hero: { name: "Cached" } }, version: 3, dirty: false }),
    );
    h.server.offline = true;
    h.server.row = remoteRow("Cached", 3);

    await store.connectCloud("u3"); // resolves, does not throw
    expect(store.aegis.getState().hero.name).toBe("Cached");
    expect(cloud.getSyncStatus()).toBe("offline");
    expect(h.maybeSingle).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000); // first retry, still offline
    expect(h.maybeSingle).toHaveBeenCalledTimes(2);
    expect(cloud.getSyncStatus()).toBe("offline");

    // Edits while offline are cached, not sent.
    store.aegis.setHero({ name: "Offline edit" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveCalls()).toHaveLength(0);
    expect(readCache("u3")).toMatchObject({ version: 3, dirty: true });

    h.server.offline = false;
    await vi.advanceTimersByTimeAsync(4000); // second retry (backoff doubled)
    expect(h.maybeSingle).toHaveBeenCalledTimes(3);
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs()).toMatchObject({
      p_expected_version: 3,
      p_state: { hero: { name: "Offline edit" } },
    });
    expect(h.server.row?.version).toBe(4);
    expect(cloud.getSyncStatus()).toBe("saved");
    expect(readCache("u3")).toMatchObject({ version: 4, dirty: false });
  });

  it("uploads a dirty cache on next load when its base version matches the remote", async () => {
    h.server.row = remoteRow("Old", 3);
    localStorage.setItem(
      "aegis.os.v2.u4",
      JSON.stringify({ state: { hero: { name: "Unsaved edit" } }, version: 3, dirty: true }),
    );
    await store.connectCloud("u4");
    expect(store.aegis.getState().hero.name).toBe("Unsaved edit");
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs()).toMatchObject({
      p_expected_version: 3,
      p_state: { hero: { name: "Unsaved edit" } },
    });
    expect(h.server.row?.version).toBe(4);
    expect(readCache("u4")).toMatchObject({ version: 4, dirty: false });
  });

  it("drops a dirty cache whose base is older than the remote (conflict rule)", async () => {
    h.server.row = remoteRow("Newer remote", 4);
    localStorage.setItem(
      "aegis.os.v2.u5",
      JSON.stringify({ state: { hero: { name: "Stale edit" } }, version: 3, dirty: true }),
    );
    await store.connectCloud("u5");
    expect(store.aegis.getState().hero.name).toBe("Newer remote");
    expect(saveCalls()).toHaveLength(0);
    expect(h.toast).toHaveBeenCalledWith("Updated from another device");
    expect(readCache("u5")).toMatchObject({ version: 4, dirty: false });
  });

  it("goes offline when a save hits a network error and pushes once back online", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u6");
    h.server.offline = true;
    store.aegis.setHero({ name: "N" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(cloud.getSyncStatus()).toBe("offline");
    h.server.offline = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(h.server.row).toMatchObject({ version: 2, state: { hero: { name: "N" } } });
    expect(cloud.getSyncStatus()).toBe("saved");
  });
});

describe("cloud sync: page lifecycle", () => {
  it("flushes a pending save immediately on pagehide", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u7");
    store.aegis.setHero({ name: "Closing" });
    expect(saveCalls()).toHaveLength(0);
    window.dispatchEvent(new Event("pagehide"));
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs().p_state.hero.name).toBe("Closing");
    await vi.advanceTimersByTimeAsync(2000);
    expect(saveCalls()).toHaveLength(1);
  });

  it("flushes a pending save immediately when the page becomes hidden", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u8");
    store.aegis.setHero({ name: "Hidden" });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    expect(saveCalls()).toHaveLength(1);
  });
});

describe("account deletion", () => {
  it("removes storage files, calls delete_my_account, clears caches and signs out", async () => {
    h.server.row = remoteRow("R", 1);
    h.server.files = ["a.webp", "b.webp"];
    localStorage.setItem("aegis.os.v2", "{}");
    localStorage.setItem("aegis.os.v1", "{}");
    await store.connectCloud("u-del");
    store.aegis.setHero({ name: "pending" }); // must NOT be saved after deletion

    await cloud.deleteAccount();

    expect(h.list).toHaveBeenCalledWith("images", "u-del", expect.anything());
    expect(h.remove).toHaveBeenCalledWith("images", ["u-del/a.webp", "u-del/b.webp"]);
    expect(h.rpc).toHaveBeenCalledWith("delete_my_account");
    expect(localStorage.getItem("aegis.os.v2.u-del")).toBeNull();
    expect(localStorage.getItem("aegis.os.v2")).toBeNull();
    expect(localStorage.getItem("aegis.os.v1")).toBeNull();
    expect(h.signOut).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(saveCalls()).toHaveLength(0);
    expect(h.server.row).toBeNull();
  });

  it("does not delete the account if removing files fails", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u-del");
    h.list.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(cloud.deleteAccount()).rejects.toThrow();
    expect(h.rpc).not.toHaveBeenCalledWith("delete_my_account");
    expect(h.signOut).not.toHaveBeenCalled();
  });
});

describe("image upload", () => {
  it("uploads under <uid>/ and returns the public URL", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u9");
    h.upload.mockResolvedValueOnce({ data: { path: "x" }, error: null });
    const { uploadImageBlob } = await import("../images");
    const url = await uploadImageBlob(new Blob(["x"], { type: "image/webp" }), "data:fallback");
    const [bucket, path, , opts] = h.upload.mock.calls[0];
    expect(bucket).toBe("images");
    expect(path).toMatch(/^u9\/[a-z0-9-]+\.webp$/);
    expect(opts).toMatchObject({ contentType: "image/webp", upsert: false });
    expect(url).toBe(`http://localhost:54321/storage/v1/object/public/images/${path}`);
  });

  it("falls back to the data URL when the upload fails", async () => {
    h.server.row = remoteRow("R", 1);
    await store.connectCloud("u9");
    h.upload.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } });
    const { uploadImageBlob } = await import("../images");
    const url = await uploadImageBlob(new Blob(["x"], { type: "image/jpeg" }), "data:fallback");
    expect(h.upload.mock.calls[0][1]).toMatch(/\.jpg$/);
    expect(url).toBe("data:fallback");
  });
});
