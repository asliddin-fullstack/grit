// In-memory fake of the Supabase endpoints the app uses, served via `context.route`.
// Semantics mirror supabase/migrations (save_hero_state CAS, delete_my_account cascade) and the
// network table in the Task 4 report.
import type { BrowserContext, Request, Route } from "@playwright/test";
import { E2E_SUPABASE_URL, TEST_EMAIL, TEST_UID } from "./env";
import type { Json } from "./state";

export interface RecordedCall {
  method: string;
  path: string;
  search: string;
  body: unknown;
  at: number;
}

// 1x1 PNG served for public storage URLs.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

export function fakeJwt(uid: string, email: string): string {
  const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
  return [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({
      sub: uid,
      email,
      role: "authenticated",
      aud: "authenticated",
      exp,
      iat: Math.floor(Date.now() / 1000),
      session_id: "e2e-session",
    }),
    "e2e-signature",
  ].join(".");
}

export class MockBackend {
  readonly uid = TEST_UID;
  readonly email = TEST_EMAIL;
  readonly base = E2E_SUPABASE_URL;
  row: { state: Json; version: number } | null = null;
  storage = new Map<string, { contentType: string; size: number }>();
  calls: RecordedCall[] = [];
  /** Requests to hosts other than the mock that look like Supabase (must stay empty). */
  foreign: string[] = [];
  /** When true every mock request fails at the network level ("Failed to fetch"). */
  offline = false;
  userDeleted = false;

  // ---- test helpers -------------------------------------------------------------------
  setRemote(state: Json | null, version = 1) {
    this.row = state === null ? null : { state: structuredClone(state), version };
  }

  /** Remote state without the client's `__saveId` nonce. */
  remoteState(): Json | null {
    if (!this.row) return null;
    const { __saveId: _ignored, ...rest } = this.row.state as Json & { __saveId?: string };
    void _ignored;
    return rest;
  }

  get version(): number {
    return this.row?.version ?? 0;
  }

  /** Simulate another device writing a newer version. */
  writeFromOtherDevice(mutate: (s: Json) => Json) {
    if (!this.row) throw new Error("no remote row");
    const next = mutate(structuredClone(this.remoteState()!));
    this.row = { state: { ...next, __saveId: "other-device" }, version: this.row.version + 1 };
  }

  saves(): Array<{ p_state: Json; p_expected_version: number }> {
    return this.calls
      .filter((c) => c.method === "POST" && c.path === "/rest/v1/rpc/save_hero_state")
      .map((c) => c.body as { p_state: Json; p_expected_version: number });
  }

  called(method: string, path: string | RegExp): RecordedCall[] {
    return this.calls.filter(
      (c) =>
        c.method === method && (typeof path === "string" ? c.path === path : path.test(c.path)),
    );
  }

  session() {
    const access_token = fakeJwt(this.uid, this.email);
    return {
      access_token,
      token_type: "bearer",
      expires_in: 315360000,
      expires_at: Math.floor(Date.now() / 1000) + 315360000,
      refresh_token: "e2e-refresh-token",
      user: this.user(),
    };
  }

  user() {
    return {
      id: this.uid,
      aud: "authenticated",
      role: "authenticated",
      email: this.email,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      identities: [],
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
  }

  // ---- wiring -------------------------------------------------------------------------
  async attach(context: BrowserContext) {
    await context.route(`${this.base}/**`, (route) => this.handle(route));
    // Never contact a real Supabase project or font CDN from tests.
    await context.route(/^https:\/\/[^/]*supabase\.(co|in)\//, (route) => {
      this.foreign.push(route.request().url());
      return route.abort("blockedbyclient");
    });
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.abort("blockedbyclient"),
    );
  }

  private cors(req: Request): Record<string, string> {
    const origin = req.headers()["origin"] ?? "*";
    return {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers":
        "*, authorization, apikey, content-type, x-client-info, x-upsert, cache-control, accept-profile, content-profile, prefer, x-supabase-api-version",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD",
      "access-control-expose-headers": "*",
    };
  }

  private json(route: Route, status: number, body: unknown) {
    return route.fulfill({
      status,
      headers: { ...this.cors(route.request()), "content-type": "application/json" },
      body: body === undefined ? "" : JSON.stringify(body),
    });
  }

  private parseBody(req: Request): unknown {
    const raw = req.postData();
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (method === "OPTIONS") {
      return route.fulfill({ status: 204, headers: this.cors(req) });
    }
    const path = url.pathname;
    const isUpload = method === "POST" && path.startsWith("/storage/v1/object/images/");
    this.calls.push({
      method,
      path,
      search: url.search,
      body: isUpload ? null : this.parseBody(req),
      at: Date.now(),
    });
    if (this.offline) return route.abort("internetdisconnected");

    const authed = (req.headers()["authorization"] ?? "").startsWith("Bearer ey");

    // ---- auth ----
    if (path === "/auth/v1/user" && method === "GET") {
      if (this.userDeleted || !authed) {
        return this.json(route, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
      }
      return this.json(route, 200, this.user());
    }
    if (path === "/auth/v1/token" && method === "POST")
      return this.json(route, 200, this.session());
    if (path === "/auth/v1/logout" && method === "POST")
      return route.fulfill({ status: 204, headers: this.cors(req) });
    if (path === "/auth/v1/otp" && method === "POST") return this.json(route, 200, {});
    if (path === "/auth/v1/authorize" && method === "GET") {
      return route.fulfill({
        status: 200,
        headers: { "content-type": "text/html" },
        body: "<!doctype html><title>Mock Google</title><h1>Mock OAuth provider</h1>",
      });
    }

    // ---- PostgREST ----
    if (path === "/rest/v1/hero_state" && method === "GET") {
      const filter = url.searchParams.get("user_id");
      const rows =
        this.row && !this.userDeleted && filter === `eq.${this.uid}` && authed
          ? [{ state: this.row.state, version: this.row.version }]
          : [];
      const accept = req.headers()["accept"] ?? "";
      if (accept.includes("vnd.pgrst.object")) {
        if (rows.length !== 1) {
          return this.json(route, 406, {
            code: "PGRST116",
            details: "The result contains 0 rows",
            hint: null,
            message: "JSON object requested, multiple (or no) rows returned",
          });
        }
        return this.json(route, 200, rows[0]);
      }
      return this.json(route, 200, rows);
    }
    if (path === "/rest/v1/rpc/save_hero_state" && method === "POST") {
      if (!authed || this.userDeleted) {
        return this.json(route, 401, {
          code: "28000",
          message: "not_authenticated",
          details: null,
          hint: null,
        });
      }
      const body = this.parseBody(req) as { p_state?: Json; p_expected_version?: number } | null;
      if (
        !body ||
        typeof body.p_state !== "object" ||
        typeof body.p_expected_version !== "number"
      ) {
        return this.json(route, 400, {
          code: "22023",
          message: "invalid_argument",
          details: null,
          hint: null,
        });
      }
      const expected = body.p_expected_version;
      if (this.row && this.row.version === expected) {
        this.row = { state: body.p_state, version: this.row.version + 1 };
      } else if (!this.row && expected === 0) {
        this.row = { state: body.p_state, version: 1 };
      } else {
        return this.json(route, 400, {
          code: "P0001",
          message: "version_conflict",
          details: null,
          hint: "Reload the latest state and retry",
        });
      }
      return this.json(route, 200, this.row.version);
    }
    if (path === "/rest/v1/rpc/delete_my_account" && method === "POST") {
      this.row = null;
      this.userDeleted = true;
      return route.fulfill({ status: 204, headers: this.cors(req) });
    }

    // ---- Storage ----
    if (path === "/storage/v1/object/list/images" && method === "POST") {
      const body = (this.parseBody(req) ?? {}) as {
        prefix?: string;
        limit?: number;
        offset?: number;
      };
      const prefix = (body.prefix ?? "").replace(/\/$/, "");
      const names = [...this.storage.keys()]
        .filter((k) => k.startsWith(prefix + "/"))
        .map((k) => k.slice(prefix.length + 1))
        .sort();
      const page = names.slice(body.offset ?? 0, (body.offset ?? 0) + (body.limit ?? 100));
      return this.json(
        route,
        200,
        page.map((name) => ({ name, id: name, metadata: { size: 1 } })),
      );
    }
    if (path === "/storage/v1/object/images" && method === "DELETE") {
      const body = (this.parseBody(req) ?? {}) as { prefixes?: string[] };
      const removed = (body.prefixes ?? []).filter((p) => this.storage.delete(p));
      return this.json(
        route,
        200,
        removed.map((name) => ({ name })),
      );
    }
    if (isUpload) {
      const objectPath = decodeURIComponent(path.slice("/storage/v1/object/images/".length));
      const buf = req.postDataBuffer();
      this.storage.set(objectPath, {
        contentType: req.headers()["content-type"] ?? "",
        size: buf?.length ?? 0,
      });
      return this.json(route, 200, { Key: `images/${objectPath}`, Id: objectPath });
    }
    if (path.startsWith("/storage/v1/object/public/images/") && method === "GET") {
      return route.fulfill({
        status: 200,
        headers: { ...this.cors(req), "content-type": "image/png" },
        body: PNG,
      });
    }

    return this.json(route, 404, { message: `e2e mock: unhandled ${method} ${path}` });
  }
}
