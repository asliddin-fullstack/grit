// Web fonts, loaded so they never hold up the first paint.
//
// The default pairing (Cinzel + Inter, and Cormorant Garamond for Cyrillic headings) is requested
// by an inline script in <head> (see __root.tsx). Fonts that only the other pairings use come in
// on demand: when that pairing is active, or when the font picker shows its previews.
const GF = "https://fonts.googleapis.com/css2?";

export const CORE_FONTS_URL =
  GF +
  "family=Cinzel:wght@400;600;700&family=Inter:wght@400;500;600;700" +
  "&family=Cormorant+Garamond:wght@600;700&display=swap";

const EXTRA_FONTS_URL =
  GF + "family=Playfair+Display:wght@500;600;700&family=Manrope:wght@400;500;600;700&display=swap";

/** Adds a stylesheet link once. A link added by script doesn't block rendering. */
function addStylesheet(href: string) {
  if (typeof document === "undefined") return;
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

/** Playfair Display and Manrope, for the "editorial" and "geometric" pairings. */
export function loadExtraFonts() {
  addStylesheet(EXTRA_FONTS_URL);
}

/** The inline <head> script that starts the core fonts without blocking the page. */
export const coreFontsScript = `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(
  CORE_FONTS_URL,
)};document.head.appendChild(l)})()`;
