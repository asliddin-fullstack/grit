import { describe, expect, it } from "vitest";
import { en } from "../en";
import { ru } from "../ru";
import { uz } from "../uz";
import { normalizeLang, translate, type MessageKey, type PluralForms } from "../index";

describe("i18n", () => {
  it("only knows en, ru and uz; anything else is English", () => {
    expect(normalizeLang("uz")).toBe("uz");
    expect(normalizeLang("ru")).toBe("ru");
    expect(normalizeLang("es")).toBe("en");
    expect(normalizeLang(undefined)).toBe("en");
  });

  it("fills placeholders and leaves unknown ones visible", () => {
    expect(translate("en", "auth.sent", { email: "a@b.c" })).toContain("a@b.c");
    expect(translate("en", "auth.sent")).toContain("{email}");
  });

  it("picks the Russian plural form by count", () => {
    const forms: PluralForms = {
      one: "{n} день",
      few: "{n} дня",
      many: "{n} дней",
      other: "{n} дня",
    };
    const dicts = { en, ru, uz } as Record<string, Record<string, unknown>>;
    dicts.ru["test.days"] = forms;
    const key = "test.days" as MessageKey;
    expect([1, 2, 5, 21, 11].map((n) => translate("ru", key, { n }))).toEqual([
      "1 день",
      "2 дня",
      "5 дней",
      "21 день",
      "11 дней",
    ]);
    delete dicts.ru["test.days"];
  });

  it("ru and uz translate every key, and keep every placeholder", () => {
    const names = (m: unknown) =>
      JSON.stringify(m)
        .match(/\{\w+\}/g)
        ?.sort()
        .filter((x, i, a) => a.indexOf(x) === i) ?? [];
    for (const key of Object.keys(en) as MessageKey[]) {
      for (const d of [ru, uz]) {
        expect(d[key], key).toBeTruthy();
        expect(names(d[key]), key).toEqual(names(en[key]));
      }
    }
  });
});
