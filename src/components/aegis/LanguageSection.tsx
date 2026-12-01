import { useEffect } from "react";
import { aegis, useAegis } from "@/lib/aegis/store";

// A small, curated set of common languages. Users still get every language
// Google Translate supports via the injected widget's dropdown.
const LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "nl", label: "Nederlands" },
  { code: "pl", label: "Polski" },
  { code: "ru", label: "Русский" },
  { code: "uk", label: "Українська" },
  { code: "tr", label: "Türkçe" },
  { code: "ar", label: "العربية" },
  { code: "hi", label: "हिन्दी" },
  { code: "zh-CN", label: "中文 (简体)" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
];

const WIDGET_ID = "aegis-google-translate";

declare global {
  interface Window {
    google?: { translate?: { TranslateElement?: new (opts: unknown, el: string) => void } };
    googleTranslateElementInit?: () => void;
  }
}

function setGoogTransCookie(lang: string) {
  // The Google widget reads this cookie to switch the target language.
  const value = lang === "en" ? "/en/en" : `/en/${lang}`;
  document.cookie = `googtrans=${value};path=/`;
  document.cookie = `googtrans=${value};path=/;domain=${location.hostname}`;
}

function ensureHideBannerCss() {
  const styleId = "aegis-gt-hide";
  if (document.getElementById(styleId)) return;
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = `
    .goog-te-banner-frame,
    .goog-te-banner-frame.skiptranslate,
    iframe.goog-te-banner-frame,
    .goog-logo-link,
    .goog-te-gadget span,
    #goog-gt-tt,
    .goog-tooltip,
    .goog-tooltip:hover,
    .goog-text-highlight { display: none !important; visibility: hidden !important; }
    body { top: 0 !important; position: static !important; }
    html { margin-top: 0 !important; }
  `;
  document.head.appendChild(style);
}

function ensureWidget() {
  ensureHideBannerCss();
  if (document.getElementById(WIDGET_ID)) return;
  const host = document.createElement("div");
  host.id = WIDGET_ID;
  host.style.position = "fixed";
  host.style.bottom = "0";
  host.style.right = "0";
  host.style.opacity = "0";
  host.style.pointerEvents = "none";
  host.style.zIndex = "-1";
  document.body.appendChild(host);

  window.googleTranslateElementInit = () => {
    if (!window.google?.translate?.TranslateElement) return;
    new window.google.translate.TranslateElement(
      { pageLanguage: "en", autoDisplay: false },
      WIDGET_ID,
    );
    // The banner can be injected asynchronously; keep enforcing hidden state.
    const enforce = () => {
      document.body.style.top = "0px";
      const frames = document.querySelectorAll(".goog-te-banner-frame");
      frames.forEach((f) => ((f as HTMLElement).style.display = "none"));
    };
    enforce();
    setTimeout(enforce, 500);
    setTimeout(enforce, 1500);
  };


  if (!document.querySelector('script[data-google-translate]')) {
    const s = document.createElement("script");
    s.src = "//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    s.async = true;
    s.dataset.googleTranslate = "1";
    document.body.appendChild(s);
  }
}

export function initLanguage(lang?: string) {
  if (!lang || lang === "en") return;
  setGoogTransCookie(lang);
  ensureWidget();
}

export function LanguageSection() {
  const state = useAegis();
  const current = state.settings.language ?? "en";

  useEffect(() => {
    ensureWidget();
  }, []);

  function apply(code: string) {
    aegis.setSettings({ language: code });
    setGoogTransCookie(code);
    ensureWidget();
    // The widget takes effect fully after reload; try soft reload.
    setTimeout(() => window.location.reload(), 150);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-stone-200 font-display uppercase tracking-widest">
          Interface language
        </p>
        <p className="text-[11px] text-stone-500 mt-1">
          Translations are fetched live from Google Translate — nothing is stored in the app.
          The page will reload to apply the new language.
        </p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {LANGUAGES.map((l) => {
          const on = current === l.code;
          return (
            <button
              key={l.code}
              onClick={() => apply(l.code)}
              className={`px-3 py-2 text-sm rounded border text-left transition-colors ${
                on
                  ? "border-dota-gold bg-dota-gold/15 text-dota-gold"
                  : "border-dota-border hover:border-dota-gold/40 text-stone-200"
              }`}
            >
              <span className="block text-[10px] uppercase tracking-widest text-stone-500">
                {l.code}
              </span>
              {l.label}
            </button>
          );
        })}
      </div>
      {current !== "en" ? (
        <button
          onClick={() => apply("en")}
          className="self-start text-[11px] uppercase tracking-widest px-3 py-1.5 border border-dota-border rounded text-stone-400 hover:text-dota-gold"
        >
          Reset to English
        </button>
      ) : null}
    </div>
  );
}
