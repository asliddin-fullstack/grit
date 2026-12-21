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
    /** normal | lost (applied, response never arrives) | hold (applied on release) | error */
    rpcMode: "normal" as "normal" | "lost" | "hold" | "error",
    /** normal | lost (applied, response never arrives) | fail (never reaches the server) */
    fetchMode: "normal" as "normal" | "lost" | "fail",
    held: [] as Array<() => void>,
  };
  const auth = {
    uid: null as string | null,
    cb: null as null | ((event: string, session: unknown) => void),
  };
  const fetch = vi.fn();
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
  return { server, auth, fetch, rpc, maybeSingle, list, remove, upload, signOut, toast };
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
    auth: {
      signOut: (...a: unknown[]) => h.signOut(...(a as [])),
      getSession: async () => ({
        data: {
          session: h.auth.uid
            ? { access_token: `tok-${h.auth.uid}`, user: { id: h.auth.uid } }
            : null,
        },
        error: null,
      }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        h.auth.cb = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  },
}));

function serverSave(expected: number, state: unknown) {
  const current = h.server.row?.version ?? 0;
  if (current !== expected) {
    return {
      data: null,
      error: { message: "version_conflict", code: "P0001", details: null, hint: null },
    };
  }
  h.server.row = { state: JSON.parse(JSON.stringify(state)), version: current + 1 };
  return { data: current + 1, error: null };
}

const never = () => new Promise<never>(() => {});

function installServer() {
  h.fetch.mockImplementation((_url: string, init: { body: string }) => {
    if (h.server.fetchMode === "fail") return never();
    const body = JSON.parse(init.body) as { p_state: unknown; p_expected_version: number };
    const r = serverSave(body.p_expected_version, body.p_state);
    if (h.server.fetchMode === "lost") return never();
    return Promise.resolve({
      ok: !r.error,
      status: r.error ? 400 : 200,
      json: async () => (r.error ? r.error : r.data),
    });
  });
  h.maybeSingle.mockImplementation(async () => {
    if (h.server.offline) return { data: null, error: NETWORK_ERROR };
    return { data: h.server.row ? { ...h.server.row } : null, error: null };
  });
  h.rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
    if (h.server.offline) return { data: null, error: NETWORK_ERROR };
    if (fn === "save_hero_state") {
      const expected = args.p_expected_version as number;
      if (h.server.rpcMode === "error") {
        return {
          data: null,
          error: { message: "invalid_argument", code: "22023", details: null, hint: null },
        };
      }
      if (h.server.rpcMode === "hold") {
        return new Promise((resolve) => {
          h.server.held.push(() => resolve(serverSave(expected, args.p_state)));
        });
      }
      const r = serverSave(expected, args.p_state);
      if (h.server.rpcMode === "lost") return never();
      return r;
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
  JSON.parse(localStorage.getItem(`grit.v1.${uid}`) ?? "null") as {
    state: { hero: { name: string } };
    version: number;
    dirty: boolean;
    pending?: string[];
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
  h.server.rpcMode = "normal";
  h.server.fetchMode = "normal";
  h.server.held = [];
  h.auth.uid = null;
  h.auth.cb = null;
  vi.stubGlobal("fetch", h.fetch);
  for (const fn of [
    h.fetch,
    h.rpc,
    h.maybeSingle,
    h.list,
    h.remove,
    h.upload,
    h.signOut,
    h.toast,
  ]) {
    fn.mockClear();
  }
  installServer();
  vi.resetModules();
  store = await import("../store");
  cloud = await import("../cloud");
});

afterEach(() => {
  store.disconnectCloud({ flush: false });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Sign in (auth snapshot) and connect the store for `uid`. */
async function connect(uid: string) {
  h.auth.uid = uid;
  h.auth.cb?.("SIGNED_IN", { access_token: `tok-${uid}`, user: { id: uid } });
  await store.connectCloud(uid);
}

const fetchCalls = () => h.fetch.mock.calls as Array<[string, RequestInit & { body: string }]>;
const fetchBody = (i: number) =>
  JSON.parse(fetchCalls()[i][1].body) as {
    p_state: { hero: { name: string } };
    p_expected_version: number;
  };

describe("cloud sync: versioned saves", () => {
  it("loads remote state and saves with the last known version, then updates it", async () => {
    h.server.row = remoteRow("Remote", 5);
    await connect("u1");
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
    await connect("u1");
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
    await connect("u1");
    store.aegis.setHero({ name: "Local" });
    expect(readCache("u1")).toMatchObject({
      version: 2,
      dirty: true,
      state: { hero: { name: "Local" } },
    });
  });

  it("first sign-in with no cloud row uploads legacy browser data with expected version 0", async () => {
    localStorage.setItem("aegis.os.v2", JSON.stringify({ hero: { name: "Legacy" } }));
    await connect("u1");
    expect(store.aegis.getState().hero.name).toBe("Legacy");
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs().p_expected_version).toBe(0);
    expect(h.server.row?.version).toBe(1);
    expect((h.server.row?.state as { hero: { name: string } }).hero.name).toBe("Legacy");
    expect(localStorage.getItem("aegis.os.v2")).toBeNull();
    expect(localStorage.getItem("aegis.os.v1")).toBeNull();
  });
});

describe("cloud sync: conflicts", () => {
  it("on version_conflict applies the remote state, toasts, and never overwrites", async () => {
    h.server.row = remoteRow("Mine-base", 5);
    await connect("u1");
    // Another device saves first.
    h.server.row = remoteRow("Other device", 6);

    store.aegis.setHero({ name: "Mine" });
    await vi.advanceTimersByTimeAsync(1000);

    expect(saveCalls()).toHaveLength(1); // no retry that could overwrite
    expect(h.server.row).toMatchObject({ version: 6, state: { hero: { name: "Other device" } } });
    expect(store.aegis.getState().hero.name).toBe("Other device");
    expect(h.toast).toHaveBeenCalledWith(cloud.CONFLICT_MESSAGE);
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
      "grit.v1.u3",
      JSON.stringify({ state: { hero: { name: "Cached" } }, version: 3, dirty: false }),
    );
    h.server.offline = true;
    h.server.row = remoteRow("Cached", 3);

    await connect("u3"); // resolves, does not throw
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
      "grit.v1.u4",
      JSON.stringify({ state: { hero: { name: "Unsaved edit" } }, version: 3, dirty: true }),
    );
    await connect("u4");
    expect(store.aegis.getState().hero.name).toBe("Unsaved edit");
    expect(saveCalls()).toHaveLength(1);
    expect(lastSaveArgs()).toMatchObject({
      p_expected_version: 3,
      p_state: { hero: { name: "Unsaved edit" } },
    });
    expect(h.server.row?.version).toBe(4);
    expect(readCache("u4")).toMatchObject({ version: 4, dirty: false });
  });

  it("reads the old cache key when the new one is missing, then moves it", async () => {
    h.server.row = remoteRow("Old", 3);
    localStorage.setItem(
      "aegis.os.v2.u-mig",
      JSON.stringify({ state: { hero: { name: "Unsynced" } }, version: 3, dirty: true }),
    );
    await connect("u-mig");
    expect(store.aegis.getState().hero.name).toBe("Unsynced");
    expect(lastSaveArgs()).toMatchObject({ p_state: { hero: { name: "Unsynced" } } });
    expect(readCache("u-mig")).toMatchObject({ version: 4, dirty: false });
    expect(localStorage.getItem("aegis.os.v2.u-mig")).toBeNull();
  });

  it("prefers the new cache key over the old one", async () => {
    h.server.row = remoteRow("Old", 3);
    localStorage.setItem(
      "aegis.os.v2.u-both",
      JSON.stringify({ state: { hero: { name: "Old key" } }, version: 3, dirty: true }),
    );
    localStorage.setItem(
      "grit.v1.u-both",
      JSON.stringify({ state: { hero: { name: "New key" } }, version: 3, dirty: true }),
    );
    await connect("u-both");
    expect(store.aegis.getState().hero.name).toBe("New key");
  });

  it("drops a dirty cache whose base is older than the remote (conflict rule)", async () => {
    h.server.row = remoteRow("Newer remote", 4);
    localStorage.setItem(
      "grit.v1.u5",
      JSON.stringify({ state: { hero: { name: "Stale edit" } }, version: 3, dirty: true }),
    );
    await connect("u5");
    expect(store.aegis.getState().hero.name).toBe("Newer remote");
    expect(saveCalls()).toHaveLength(0);
    expect(h.toast).toHaveBeenCalledWith(cloud.CONFLICT_MESSAGE);
    expect(readCache("u5")).toMatchObject({ version: 4, dirty: false });
  });

  it("goes offline when a save hits a network error and pushes once back online", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u6");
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
  it("on pagehide sends the pending save synchronously as a keepalive fetch", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u7");
    store.aegis.setHero({ name: "Closing" });
    expect(fetchCalls()).toHaveLength(0);
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchCalls()).toHaveLength(1); // synchronously, inside the event handler
    const [url, init] = fetchCalls()[0];
    expect(url).toBe("http://localhost:54321/rest/v1/rpc/save_hero_state");
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(init.headers).toMatchObject({
      apikey: "test-key",
      Authorization: "Bearer tok-u7",
      "Content-Type": "application/json",
    });
    expect(fetchBody(0)).toMatchObject({
      p_expected_version: 1,
      p_state: { hero: { name: "Closing" } },
    });
    await vi.advanceTimersByTimeAsync(2000);
    expect(saveCalls()).toHaveLength(0); // the debounced save was replaced, not repeated
    expect(h.server.row?.version).toBe(2);
    expect(cloud.getSyncStatus()).toBe("saved");
    expect(readCache("u7")).toMatchObject({ version: 2, dirty: false });
  });

  it("sends a keepalive save when the page becomes hidden", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u8");
    store.aegis.setHero({ name: "Hidden" });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    expect(fetchCalls()).toHaveLength(1);
    expect(fetchCalls()[0][1].keepalive).toBe(true);
  });

  it("falls back to the normal RPC when the body exceeds the keepalive limit", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u8");
    store.aegis.setHero({ name: "x".repeat(cloud.KEEPALIVE_MAX_BYTES) });
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchCalls()).toHaveLength(0);
    expect(saveCalls()).toHaveLength(1);
    expect(readCache("u8")).toMatchObject({ dirty: true });
  });

  async function closeTabAndReopen(uid: string) {
    // The old page is gone: no flush, no more responses processed.
    store.disconnectCloud({ flush: false });
    h.server.rpcMode = "normal";
    h.server.fetchMode = "normal";
    vi.resetModules();
    store = await import("../store");
    cloud = await import("../cloud");
    await connect(uid);
  }

  it("hide during an in-flight save (page stays alive): one follow-up save with the real version", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u10");
    h.server.rpcMode = "hold";
    store.aegis.setHero({ name: "edit1" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveCalls()).toHaveLength(1);
    store.aegis.setHero({ name: "edit2" });
    window.dispatchEvent(new Event("pagehide"));
    // Nothing extra is sent with a guessed version; the dirty cache is on disk.
    expect(fetchCalls()).toHaveLength(0);
    expect(saveCalls()).toHaveLength(1);
    expect(readCache("u10")).toMatchObject({
      version: 1,
      dirty: true,
      state: { hero: { name: "edit2" } },
    });
    expect(readCache("u10")?.pending).toHaveLength(1);

    h.server.rpcMode = "normal";
    h.server.held.splice(0).forEach((release) => release());
    await vi.advanceTimersByTimeAsync(5000);

    expect(saveCalls()).toHaveLength(2);
    expect(lastSaveArgs()).toMatchObject({
      p_expected_version: 2,
      p_state: { hero: { name: "edit2" } },
    });
    expect(h.server.row).toMatchObject({ version: 3, state: { hero: { name: "edit2" } } });
    expect(h.toast).not.toHaveBeenCalled();
    expect(cloud.getSyncStatus()).toBe("saved");
  });

  it("in-flight save conflicts with device B, then hide: B is never overwritten", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u16");
    h.server.rpcMode = "hold";
    store.aegis.setHero({ name: "mine1" });
    await vi.advanceTimersByTimeAsync(1000);
    h.server.row = remoteRow("Device B", 2); // B saves before our held request is applied
    store.aegis.setHero({ name: "mine2" });
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchCalls()).toHaveLength(0);

    h.server.rpcMode = "normal";
    h.server.held.splice(0).forEach((release) => release());
    await vi.advanceTimersByTimeAsync(5000);

    expect(saveCalls()).toHaveLength(1); // only the conflicted one
    expect(h.server.row).toMatchObject({ version: 2, state: { hero: { name: "Device B" } } });
    expect(store.aegis.getState().hero.name).toBe("Device B");
    expect(h.toast).toHaveBeenCalledWith(cloud.CONFLICT_MESSAGE);
  });

  it("unload during an in-flight save: the next load recovers the latest edit via the pending id", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u11");
    h.server.rpcMode = "lost"; // edit1 lands on the server, its response never arrives
    store.aegis.setHero({ name: "edit1" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.server.row?.version).toBe(2);
    store.aegis.setHero({ name: "edit2" });
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchCalls()).toHaveLength(0);

    await closeTabAndReopen("u11");

    expect(store.aegis.getState().hero.name).toBe("edit2");
    expect(h.server.row).toMatchObject({ version: 3, state: { hero: { name: "edit2" } } });
    expect(lastSaveArgs().p_expected_version).toBe(2);
    expect(h.toast).not.toHaveBeenCalled();
    expect(readCache("u11")).toMatchObject({ version: 3, dirty: false, pending: [] });
    expect(store.aegis.getState()).not.toHaveProperty("__saveId");
  });

  it("a remote row carrying a recently confirmed own id is adopted, not a conflict", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u17");
    store.aegis.setHero({ name: "saved" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.server.row?.version).toBe(2);
    // Simulate our client believing it is one version behind its own confirmed save.
    const cache = readCache("u17")!;
    localStorage.setItem(
      "grit.v1.u17",
      JSON.stringify({ ...cache, version: 1, dirty: true, pending: [] }),
    );
    await closeTabAndReopen("u17");
    expect(h.toast).not.toHaveBeenCalled();
    expect(h.server.row?.version).toBe(3);
    expect(store.aegis.getState().hero.name).toBe("saved");
  });
});

describe("cloud sync: session isolation and cache hygiene", () => {
  it("a closed session never sends after another user signs in", async () => {
    h.server.row = remoteRow("Shared", 1);
    await connect("uA");
    h.server.rpcMode = "hold";
    store.aegis.setHero({ name: "A-edit1" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveCalls()).toHaveLength(1); // held in flight
    store.aegis.setHero({ name: "A-edit2" });
    void store.disconnectCloud(); // waits for the in-flight answer before its single flush
    expect(saveCalls()).toHaveLength(1);

    h.server.rpcMode = "normal";
    await connect("uB");
    h.server.held.splice(0).forEach((release) => release());
    await vi.advanceTimersByTimeAsync(10_000);
    const names = saveCalls().map(
      (c) => (c[1] as { p_state: { hero: { name: string } } }).p_state.hero.name,
    );
    expect(names.filter((n) => n.startsWith("A-"))).toEqual(["A-edit1"]);
  });

  it("sign-out during an in-flight save sends one final save with the real version", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u18");
    h.server.rpcMode = "hold";
    store.aegis.setHero({ name: "e1" });
    await vi.advanceTimersByTimeAsync(1000);
    store.aegis.setHero({ name: "e2" });
    const done = store.disconnectCloud({ forget: true });
    h.server.rpcMode = "normal";
    h.server.held.splice(0).forEach((release) => release());
    await done;
    expect(saveCalls()).toHaveLength(2);
    expect(lastSaveArgs()).toMatchObject({
      p_expected_version: 2,
      p_state: { hero: { name: "e2" } },
    });
    expect(h.server.row?.version).toBe(3);
    expect(readCache("u18")).toBeNull();
  });

  it("explicit sign-out clears the cache once the final save succeeds", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u12");
    store.aegis.setHero({ name: "last" });
    expect(readCache("u12")).not.toBeNull();
    store.disconnectCloud({ forget: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.server.row).toMatchObject({ version: 2, state: { hero: { name: "last" } } });
    expect(readCache("u12")).toBeNull();
  });

  it("explicit sign-out with nothing pending clears the cache immediately", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u13");
    expect(readCache("u13")).not.toBeNull();
    store.disconnectCloud({ forget: true });
    expect(readCache("u13")).toBeNull();
  });

  it("explicit sign-out keeps a dirty cache when the final save fails", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u14");
    store.aegis.setHero({ name: "unsaved" });
    h.server.offline = true;
    store.disconnectCloud({ forget: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(readCache("u14")).toMatchObject({ dirty: true, state: { hero: { name: "unsaved" } } });
  });

  it("persistent save errors keep backing off (2s, 4s, 8s…)", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u15");
    h.server.rpcMode = "error";
    store.aegis.setHero({ name: "x" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveCalls()).toHaveLength(1);
    expect(cloud.getSyncStatus()).toBe("error");
    await vi.advanceTimersByTimeAsync(2000);
    expect(saveCalls()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(3999);
    expect(saveCalls()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(saveCalls()).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(7999);
    expect(saveCalls()).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(saveCalls()).toHaveLength(4);
    h.server.rpcMode = "normal";
    await vi.advanceTimersByTimeAsync(16_000);
    expect(saveCalls()).toHaveLength(5);
    expect(cloud.getSyncStatus()).toBe("saved");
  });

  it("the conflict toast says local changes were replaced", () => {
    expect(cloud.CONFLICT_MESSAGE).toBe(
      "Updated from another device — your unsaved changes on this device were replaced.",
    );
  });
});

describe("account deletion", () => {
  it("removes storage files, calls delete_my_account, clears caches and signs out", async () => {
    h.server.row = remoteRow("R", 1);
    h.server.files = ["a.webp", "b.webp"];
    localStorage.setItem("aegis.os.v2", "{}");
    localStorage.setItem("aegis.os.v1", "{}");
    localStorage.setItem("aegis.os.v2.u-del", "{}");
    await connect("u-del");
    store.aegis.setHero({ name: "pending" }); // must NOT be saved after deletion

    await cloud.deleteAccount();

    expect(h.list).toHaveBeenCalledWith("images", "u-del", expect.anything());
    expect(h.remove).toHaveBeenCalledWith("images", ["u-del/a.webp", "u-del/b.webp"]);
    expect(h.rpc).toHaveBeenCalledWith("delete_my_account");
    expect(localStorage.getItem("grit.v1.u-del")).toBeNull();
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
    await connect("u-del");
    h.list.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(cloud.deleteAccount()).rejects.toThrow();
    expect(h.rpc).not.toHaveBeenCalledWith("delete_my_account");
    expect(h.signOut).not.toHaveBeenCalled();
  });
});

describe("image upload", () => {
  it("uploads under <uid>/ and returns the public URL", async () => {
    h.server.row = remoteRow("R", 1);
    await connect("u9");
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
    await connect("u9");
    h.upload.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } });
    const { uploadImageBlob } = await import("../images");
    const url = await uploadImageBlob(new Blob(["x"], { type: "image/jpeg" }), "data:fallback");
    expect(h.upload.mock.calls[0][1]).toMatch(/\.jpg$/);
    expect(url).toBe("data:fallback");
  });
});
