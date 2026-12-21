import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { AUTH_STORAGE_KEY } from "./env";
import { MockBackend } from "./mock-supabase";
import { baseState, type Json } from "./state";

export { expect };
export * from "./state";
export * from "./env";

type Fixtures = {
  /** Remote hero_state seeded before the app loads (null = no row yet). */
  remoteState: Json | null;
  backend: MockBackend;
  /** A page whose browser holds a valid (fake) Supabase session, already on the dashboard. */
  signedIn: Page;
};

/** Store a session in localStorage under the supabase-js key (once per tab, if none is there). */
export async function seedSession(context: BrowserContext, backend: MockBackend) {
  await context.addInitScript(
    ({ key, value }) => {
      // Once per tab: a later sign-out in this tab must stick across reloads.
      if (location.port === "54321" || sessionStorage.getItem("e2e-seeded")) return;
      sessionStorage.setItem("e2e-seeded", "1");
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(backend.session()) },
  );
}

/** Navigate and wait until the hero is loaded and in sync. */
export async function openApp(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.getByText("Loading your hero…")).toHaveCount(0);
  await expect(syncStatus(page, "saved")).toBeVisible();
}

const SYNC_NAMES = {
  // Any UI language: tests that switch to Russian or Uzbek still wait for the saved state.
  saved: /^(All changes saved|Все изменения сохранены|Barcha oʻzgarishlar saqlandi)$/,
  saving: "Saving changes…",
  offline: /^Offline: changes are kept/,
  error: /^Sync error/,
} as const;

/** The desktop rail's sync indicator in the given state. */
export function syncStatus(page: Page, s: keyof typeof SYNC_NAMES) {
  return page.getByRole("status", { name: SYNC_NAMES[s] });
}

/** Client-side navigation through the desktop rail. */
export async function navTo(page: Page, label: string) {
  await page.getByRole("navigation").getByRole("link", { name: label, exact: true }).click();
}

/** Wait until the backend holds a state for which `check` is true. */
export async function expectRemote(
  backend: MockBackend,
  check: (s: Json) => unknown,
  message?: string,
) {
  await expect
    .poll(
      () => {
        const s = backend.remoteState();
        try {
          return s ? Boolean(check(s)) : false;
        } catch {
          return false;
        }
      },
      { message: message ?? "remote state matches", timeout: 10_000 },
    )
    .toBe(true);
}

export const test = base.extend<Fixtures>({
  remoteState: [baseState(), { option: true }],
  backend: async ({}, use) => {
    await use(new MockBackend());
  },
  context: async ({ context, backend }, use) => {
    await backend.attach(context);
    await use(context);
    expect(backend.foreign, "no request may reach a real Supabase project").toEqual([]);
  },
  signedIn: async ({ page, context, backend, remoteState }, use) => {
    backend.setRemote(remoteState, 1);
    await seedSession(context, backend);
    await openApp(page, "/");
    await use(page);
  },
});
