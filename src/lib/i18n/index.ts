import { en } from "./en";
import { ru } from "./ru";
import { uz } from "./uz";

/**
 * Grit's UI languages. English is the source: `ru` and `uz` must define every key of `en`
 * (enforced by the `Messages` type), so a missing translation fails the type check.
 * User-entered text (hero, habit, quest, book and shop names) is never translated.
 */
export type Lang = "en" | "ru" | "uz";

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "ru", label: "Русский", short: "RU" },
  { code: "uz", label: "Oʻzbekcha", short: "UZ" },
];

/** A message that depends on a count `{n}`; keys are `Intl.PluralRules` categories. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralForms;
export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, Message>;
export type Vars = Record<string, string | number>;
export type TFunction = (key: MessageKey, vars?: Vars) => string;

const DICTS: Record<Lang, Messages> = { en, ru, uz };

/** Any stored value that is not one of our three languages (e.g. "es" from the old picker) is English. */
export function normalizeLang(x: unknown): Lang {
  return x === "ru" || x === "uz" ? x : "en";
}

const pluralRules = new Map<Lang, Intl.PluralRules>();
function pluralCategory(lang: Lang, n: number): Intl.LDMLPluralRule {
  let rules = pluralRules.get(lang);
  if (!rules) {
    rules = new Intl.PluralRules(lang);
    pluralRules.set(lang, rules);
  }
  return rules.select(n);
}

export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
  const msg = DICTS[lang][key] ?? en[key];
  const text =
    typeof msg === "string" ? msg : (msg[pluralCategory(lang, Number(vars?.n ?? 0))] ?? msg.other);
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

// ---- The language outside React state: the sign-in page, toasts and other lib code ----
// The app keeps this in step with the account's language (see useLangSync), so it is also
// what the sign-in page shows after signing out.

const LOCAL_KEY = "grit.lang";
const listeners = new Set<() => void>();

function readLocal(): Lang {
  try {
    return normalizeLang(globalThis.localStorage?.getItem(LOCAL_KEY));
  } catch {
    return "en";
  }
}

let localLang: Lang = readLocal();

export function getLocalLang(): Lang {
  return localLang;
}

export function setLocalLang(lang: Lang) {
  if (lang === localLang) return;
  localLang = lang;
  try {
    localStorage.setItem(LOCAL_KEY, lang);
  } catch {
    // Private mode / storage full: the choice still applies for this visit.
  }
  listeners.forEach((l) => l());
}

export function subscribeLocalLang(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Translate with the current language, for code that runs outside React (toasts, lib code). */
export function tNow(key: MessageKey, vars?: Vars): string {
  return translate(localLang, key, vars);
}

/** Locale for dates and numbers in the given language (Uzbek in Latin script). */
export function dateLocale(lang: Lang = localLang): string {
  return lang === "ru" ? "ru-RU" : lang === "uz" ? "uz-Latn-UZ" : "en-US";
}

/** "Dec 21" style short date in the current language. */
export function shortDate(d: Date, lang: Lang = localLang): string {
  return d.toLocaleDateString(dateLocale(lang), { month: "short", day: "numeric" });
}
