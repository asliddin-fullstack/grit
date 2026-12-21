import { baseState, book, expect, habit, openApp, quest, shopItem, test } from "./fixtures";

// English UI words that must not survive on a Russian screen. User content below is Russian,
// so any hit is a missed translation.
const ENGLISH = [
  "Habits",
  "Quest",
  "Library",
  "Shop",
  "Trophy",
  "Focus Timer",
  "Settings",
  "Add ",
  "Delete",
  "Today",
  "Claim",
  "Purchase",
  "Sort by",
  "Level",
  "Strength",
  "Intellect",
  "Vitality",
  "No active",
  "Start Session",
  "Saved",
  "Active",
  "Manage",
  "All habits",
];

test.use({
  remoteState: baseState({
    habits: [habit("Зарядка")],
    quests: [quest("Отчёт")],
    library: [book("Война и мир")],
    shop: [shopItem("Кино", "silver", 1)],
    settings: {
      theme: "stone",
      font: "cinzel",
      sound: false,
      haptics: false,
      tourSeen: true,
      language: "ru",
    },
  }),
});

for (const path of ["/", "/habits", "/quests", "/library", "/shop", "/timer", "/trophies"]) {
  test(`${path} shows no English UI in Russian`, async ({ signedIn: page }) => {
    await openApp(page, path);
    // The dashboard has no page title, only the hero name; the word check below still covers it.
    if (path !== "/") await expect(page.locator("main h1").first()).toHaveText(/[А-Яа-яЁё]/);
    const text = await page.locator("body").innerText();
    const left = ENGLISH.filter((w) => text.includes(w));
    expect(left, `English left on ${path}`).toEqual([]);
  });
}
