import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { aegis, useAegis } from "@/lib/aegis/store";
import {
  getLocalLang,
  normalizeLang,
  setLocalLang,
  subscribeLocalLang,
  translate,
  type Lang,
  type TFunction,
} from "./index";

const serverLang = (): Lang => "en";

/** The language to show: the account's choice once loaded, else this browser's choice. */
export function useLang(): Lang {
  const saved = useAegis().settings.language;
  const local = useSyncExternalStore(subscribeLocalLang, getLocalLang, serverLang);
  return saved ? normalizeLang(saved) : local;
}

export function useT(): { t: TFunction; lang: Lang } {
  const lang = useLang();
  const t = useCallback<TFunction>((key, vars) => translate(lang, key, vars), [lang]);
  return { t, lang };
}

/** Signed in: save the choice to the account (synced) and to this browser. */
export function chooseLang(lang: Lang) {
  aegis.setSettings({ language: lang });
  setLocalLang(lang);
}

/** Mount once at the root: keeps <html lang> and the browser's copy in step with the shown language. */
export function useLangSync() {
  const lang = useLang();
  const saved = useAegis().settings.language;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // Copy only the account's saved choice into this browser. While hydrating, useLang briefly
  // reports the server's "en"; writing that back would wipe the visitor's own choice.
  useEffect(() => {
    if (saved) setLocalLang(normalizeLang(saved));
  }, [saved]);
}

/** Put React nodes (links, styled spans) into a translated sentence: "Agree to {terms}" → [..]. */
export function fill(text: string, parts: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((seg, i) => {
    const name = /^\{(\w+)\}$/.exec(seg)?.[1];
    return name && name in parts ? createElement(Fragment, { key: i }, parts[name]) : seg;
  });
}
