import { AUTH_STORAGE_KEY, cacheKey, expect, test } from "./fixtures";

test.describe("signed out", () => {
  test("visiting / redirects to /auth", async ({ page, backend }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/auth$/);
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(backend.called("GET", "/rest/v1/hero_state")).toHaveLength(0);
  });

  test("Google button starts OAuth with redirect back to the app origin", async ({ page }) => {
    await page.goto("/auth");
    const appOrigin = new URL(page.url()).origin;
    const authorize = page.waitForRequest((r) => r.url().includes("/auth/v1/authorize"));
    await page.getByRole("button", { name: "Continue with Google" }).click();
    const url = new URL((await authorize).url());
    expect(url.origin).toBe("http://127.0.0.1:54321");
    expect(url.searchParams.get("provider")).toBe("google");
    expect(url.searchParams.get("redirect_to")).toBe(appOrigin + "/");
    // PKCE flow.
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    await expect(page.getByRole("heading", { name: "Mock OAuth provider" })).toBeVisible();
  });

  test("magic link posts /otp and shows the sent state", async ({ page, backend }) => {
    await page.goto("/auth");
    await page.getByLabel("Email address").fill("someone@example.test");
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText("We sent a sign-in link to");
    await expect(page.getByText("someone@example.test")).toBeVisible();
    const otp = backend.called("POST", "/auth/v1/otp");
    expect(otp).toHaveLength(1);
    const body = otp[0].body as { email: string; create_user: boolean };
    expect(body.email).toBe("someone@example.test");
    expect(body.create_user).toBe(true);
    expect(otp[0].search).toContain(
      "redirect_to=" + encodeURIComponent(new URL(page.url()).origin + "/"),
    );
    await page.getByRole("button", { name: "Use a different email" }).click();
    await expect(page.getByLabel("Email address")).toBeVisible();
  });

  test("an auth error code from the redirect is shown with fixed copy", async ({ page }) => {
    await page.goto("/auth?error=otp_expired");
    await expect(page.getByRole("alert")).toHaveText(
      /expired or was opened in a different browser/,
    );
  });
});

test("sign out returns to /auth and clears the session and hero cache", async ({
  signedIn: page,
  backend,
}) => {
  expect(await page.evaluate((k) => localStorage.getItem(k), cacheKey())).not.toBeNull();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText(backend.email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/auth$/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(backend.called("POST", "/auth/v1/logout")).toHaveLength(1);
  const storage = await page.evaluate(
    ([a, c]) => ({ auth: localStorage.getItem(a), cache: localStorage.getItem(c) }),
    [AUTH_STORAGE_KEY, cacheKey()],
  );
  expect(storage).toEqual({ auth: null, cache: null });
  // Going back to / now stays signed out.
  await page.goto("/");
  await expect(page).toHaveURL(/\/auth$/);
});
