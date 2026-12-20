import { baseState, expect, expectRemote, test, type Json } from "./fixtures";

type G = { id: string; title: string; current: number; target: number; unit?: string };
const goals = (s: Json) => s.goals as G[];

test.use({ remoteState: baseState() });

test("add, progress to completion, step back and delete a goal on the dashboard", async ({
  signedIn: page,
  backend,
}) => {
  await page.getByRole("button", { name: "+", exact: true }).click();
  await page.getByPlaceholder("Goal title").fill("Run 10k");
  await page.getByPlaceholder("Target").fill("2");
  await page.getByPlaceholder("unit").fill("km");
  await page.getByRole("button", { name: "Forge Goal" }).click();

  // The sortable <li> carries role="button" from dnd-kit, so match it by tag.
  const row = page.locator("li").filter({ hasText: "Run 10k" });
  await expect(row).toContainText("0/2 km");
  await expectRemote(backend, (s) => goals(s).some((g) => g.title === "Run 10k" && g.target === 2));

  await row.getByRole("button", { name: "Increment" }).click();
  await row.getByRole("button", { name: "Increment" }).click();
  await expect(row).toContainText("2/2 km");
  await expect(page.getByText("🏆 Trophy: Goal Achieved")).toBeVisible();
  // Capped at the target.
  await row.getByRole("button", { name: "Increment" }).click();
  await expect(row).toContainText("2/2 km");

  await row.getByRole("button", { name: "Decrement" }).click();
  await expect(row).toContainText("1/2 km");
  await expectRemote(backend, (s) => goals(s)[0]?.current === 1);

  await row.getByRole("button", { name: "Delete goal" }).click();
  await page
    .getByRole("dialog", { name: "Delete this goal?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(row).toHaveCount(0);
  await expectRemote(backend, (s) => goals(s).length === 0);
});
