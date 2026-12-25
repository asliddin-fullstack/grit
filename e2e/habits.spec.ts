import {
  baseState,
  daysAgo,
  dayKey,
  expect,
  expectRemote,
  habit,
  navTo,
  openApp,
  shopItem,
  test,
  type Json,
} from "./fixtures";

const READ = habit("Read 20 pages", { attribute: "vit", xpPerCheck: 5, order: 0 });
const WALK = habit("Morning walk", { attribute: "str", xpPerCheck: 10, order: 1 });
const SNACK = shopItem("Snack", "bronze", 1);

type S = Json & {
  hero: { xp: Record<string, number> };
  coins: Record<string, number>;
  habits: Array<{ id: string; name: string; order: number }>;
  habitLogs: Record<string, Record<string, true>>;
};
const st = (s: Json) => s as S;

test.use({ remoteState: baseState({ habits: [READ, WALK], shop: [SNACK] }) });

test.beforeEach(async ({ signedIn: page }) => {
  await navTo(page, "Habits");
  await expect(page.getByRole("heading", { name: "Habits", level: 1 })).toBeVisible();
});

test("add a habit", async ({ page, backend }) => {
  await page.getByRole("button", { name: "+ Add Habit" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Habit" });
  await dialog.getByPlaceholder("e.g. Meditate 10 minutes").fill("Meditate");
  await dialog.getByRole("button", { name: "Add habit" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("group", { name: "Meditate" })).toBeVisible();
  await expectRemote(backend, (s) => st(s).habits.some((h) => h.name === "Meditate"));
});

test("check then uncheck pays and fully refunds (XP and coins unchanged)", async ({
  page,
  backend,
}) => {
  const row = page.getByRole("group", { name: READ.name as string });
  await row.getByRole("button", { name: "Check" }).click();
  await expect(row.getByRole("button", { name: "Uncheck" })).toBeVisible();
  await expectRemote(backend, (s) => st(s).hero.xp.vit === 5 && st(s).coins.bronze === 1);
  expect(st(backend.remoteState()!).habitLogs[dayKey()]).toEqual({ [READ.id as string]: true });

  await row.getByRole("button", { name: "Uncheck" }).click();
  await expect(row.getByRole("button", { name: "Check" })).toBeVisible();
  await expectRemote(backend, (s) => st(s).hero.xp.vit === 0 && st(s).coins.bronze === 0);
  expect(st(backend.remoteState()!).habitLogs[dayKey()]).toBeUndefined();

  await navTo(page, "Dashboard");
  await expect(page.getByText("0 total •")).toBeVisible();
});

test("edit a habit", async ({ page, backend }) => {
  await page
    .getByRole("group", { name: WALK.name as string })
    .getByRole("button", { name: "More actions" })
    .click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Habit" });
  await dialog.getByLabel("Name").fill("Evening walk");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("group", { name: "Evening walk" })).toBeVisible();
  await expect(page.getByRole("group", { name: WALK.name as string })).toHaveCount(0);
  await expectRemote(backend, (s) => st(s).habits.some((h) => h.name === "Evening walk"));
});

test("delete asks for confirmation", async ({ page, backend }) => {
  const row = page.getByRole("group", { name: WALK.name as string });
  await row.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this habit?" });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
  await expectRemote(backend, (s) => st(s).habits.length === 1);
});

test("reorder with the keyboard", async ({ page, backend }) => {
  const groups = page.getByRole("group");
  await expect(groups.nth(0)).toHaveAccessibleName(READ.name as string);
  const handle = page.getByRole("button", { name: `Reorder ${READ.name}` });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(groups.nth(0)).toHaveAccessibleName(WALK.name as string);
  await expect(groups.nth(1)).toHaveAccessibleName(READ.name as string);
  await expectRemote(backend, (s) => {
    const order = Object.fromEntries(st(s).habits.map((h) => [h.name, h.order]));
    return order[WALK.name as string] < order[READ.name as string];
  });
});

test("heatmap selects a day without toggling anything; the row then toggles that day", async ({
  page,
  backend,
}) => {
  const yesterday = daysAgo(1);
  const before = backend.saves().length;
  await page.getByRole("button", { name: `${yesterday}: 0 habits completed` }).click();
  await expect(
    page.getByRole("button", { name: `${yesterday}: 0 habits completed` }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
  // Selecting a date is display-only.
  await page.waitForTimeout(1_500);
  expect(backend.saves().length).toBe(before);

  await page
    .getByRole("group", { name: READ.name as string })
    .getByRole("button", { name: "Check" })
    .click();
  await expectRemote(backend, (s) => st(s).habitLogs[yesterday]?.[READ.id as string] === true);
  expect(st(backend.remoteState()!).habitLogs[dayKey()]).toBeUndefined();
  await expect(page.getByRole("button", { name: `${yesterday}: 1 habit completed` })).toBeVisible();
});

test("unchecking is refused once the reward coins were spent", async ({ page, backend }) => {
  const row = page.getByRole("group", { name: READ.name as string });
  await row.getByRole("button", { name: "Check" }).click();
  await navTo(page, "Shop");
  await page.getByRole("button", { name: "Purchase" }).click();
  await expect(page.getByText("Acquired: Snack")).toBeVisible();
  await navTo(page, "Habits");
  await row.getByRole("button", { name: "Uncheck" }).click();
  await expect(page.getByText("Can't undo: not enough bronze coins to refund")).toBeVisible();
  await expect(row.getByRole("button", { name: "Uncheck" })).toBeVisible();
  await expectRemote(
    backend,
    (s) =>
      st(s).hero.xp.vit === 5 &&
      st(s).coins.bronze === 0 &&
      (s.purchases as unknown[]).length === 1,
  );
});

test("a reload keeps today's check", async ({ page, backend }) => {
  await page
    .getByRole("group", { name: READ.name as string })
    .getByRole("button", { name: "Check" })
    .click();
  await expectRemote(backend, (s) => st(s).hero.xp.vit === 5);
  await openApp(page, "/habits");
  await expect(
    page.getByRole("group", { name: READ.name as string }).getByRole("button", { name: "Uncheck" }),
  ).toBeVisible();
});

test("checking a habit can be undone from the toast", async ({ page, backend }) => {
  const row = page.getByRole("group", { name: WALK.name as string });
  await row.getByRole("button", { name: "Check", exact: true }).click();
  await expect(row.getByRole("button", { name: "Uncheck" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("button", { name: "Check", exact: true })).toBeVisible();
  await expectRemote(backend, (s) => {
    const logs = (s as { habitLogs?: Record<string, Record<string, boolean>> }).habitLogs ?? {};
    return !Object.values(logs).some((day) => day[WALK.id as string]);
  });
});

test("a weekday habit is saved with its days and skipped on other days", async ({
  page,
  backend,
}) => {
  await page.getByRole("button", { name: "+ Add Habit" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Habit" });
  await dialog.getByPlaceholder("e.g. Meditate 10 minutes").fill("Gym");
  await dialog.getByRole("button", { name: "Some days" }).click();
  // Defaults to Mon/Wed/Fri; pick only a day that isn't today.
  const today = new Date().getDay();
  const other = (today + 1) % 7;
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const group = dialog.getByRole("group", { name: "Repeat" });
  await group.getByRole("button", { name: names[other], exact: true }).click();
  for (const d of [1, 3, 5]) {
    if (d === other) continue;
    await group.getByRole("button", { name: names[d], exact: true }).click();
  }
  await dialog.getByRole("button", { name: "Add habit" }).click();
  await expectRemote(backend, (s) =>
    (st(s).habits as Array<{ name: string; schedule?: { days: number[] } }>).some(
      (h) => h.name === "Gym" && h.schedule?.days.join() === String(other),
    ),
  );
  await navTo(page, "Dashboard");
  await expect(page.getByRole("button", { name: "Check: Read 20 pages" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check: Gym" })).toHaveCount(0);
  await expect(page.getByText("1 more not due today")).toBeVisible();
});

test.describe("streak freezes", () => {
  test.use({
    remoteState: baseState({ habits: [READ, WALK], coins: { gold: 0, silver: 5, bronze: 0 } }),
  });
  test("can be bought in the shop", async ({ page, backend }) => {
    await navTo(page, "Shop");
    await page.getByRole("button", { name: /^Buy/ }).click();
    await expect(page.getByText("Streak freeze bought")).toBeVisible();
    await expectRemote(backend, (s) => {
      const x = s as { streakFreezes?: number; coins: { silver: number } };
      return x.streakFreezes === 1 && x.coins.silver === 3;
    });
  });
});

test("weekly review shows the week's habits and steps back a week", async ({ page }) => {
  await navTo(page, "Weekly Review");
  await expect(page.getByRole("heading", { name: "Weekly Review", level: 1 })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("rowheader", { name: /Read 20 pages/ })).toBeVisible();
  await expect(table.getByRole("rowheader", { name: /Morning walk/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next week" })).toBeDisabled();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByRole("button", { name: "Next week" })).toBeEnabled();
});
