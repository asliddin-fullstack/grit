# Languages, beginner tour and UI/UX pass: design

Approved in conversation on 2026-12-21 ("use Latin and do all UI/UX improvements").

## Why

- **Languages.** Language switching went through a hidden Google Translate widget. It offered 16 languages, reloaded the page on every switch, and machine-translated user content such as hero and habit names. The owner wants only English (the default), Russian and Uzbek, translated properly.
- **Tour.** The FAQ tab explained the app after the fact. Beginners need a short, friendly introduction that they can skip.
- **UI/UX.** A phone and desktop audit found friction in navigation, the dashboard order, crowded cards, the trophy wall's length, low contrast and missing undo.

## Goals

1. **Three languages:** `en` (default), `ru`, `uz` (Uzbek in Latin script). Switching is instant, with no reload. No Google and no third-party scripts.
2. **What gets translated:** every piece of app UI text, including toasts, trophy titles and descriptions, rank names and attribute labels. User-entered text (hero, habit, quest, book and shop names) is never translated.
3. **Where the language is stored:** in `settings.language`, which syncs with the account. Before sign-in, the choice is kept in localStorage (`grit.lang`). The sign-in page has an EN · RU · UZ switch.
4. **Unsupported codes:** any stored language other than en, ru or uz (left over from the old 16) falls back to English.
5. **Russian plurals:** handled with `Intl.PluralRules`. No library.
6. **Beginner tour, replacing the FAQ tab:**
   - Five cards: Welcome (with the language picker), Habits, Quests, Coins & Shop, Focus Timer & Trophies.
   - Every card has Next, Back, progress dots and Skip. The last card says "Start" and opens the Add Habit dialog.
   - It shows once for a new hero. Heroes that already have habits, quests or books never see it automatically.
   - Settings → Profile gets a "Show the tour again" button.
   - Whether the tour was seen is stored in `settings.tourSeen` (synced).
7. **UI/UX:**
   1. A phone bottom navigation bar: Dashboard, Habits, Quests, Timer, and More (which opens the existing drawer).
   2. The dashboard puts "Today" first: unchecked habits due today plus active quests. Attributes come after.
   3. Edit and delete on habit and quest cards move into a "⋯" menu.
   4. The Trophy Wall shows "unlocked / total" per section and folds locked cards away. Each section shows its next locked trophy and a "Show all" toggle.
   5. Low-contrast grey text is brightened (`stone-500` → `stone-400` on dark panels).
   6. Checking a habit plays a short pop animation and shows a toast with "Undo".

## Non-goals

- The privacy and terms pages are not translated; they stay in English.
- No automatic language detection. English is the default.
- No translation library and no runtime fetching of dictionaries.

## Approaches considered

- **i18n:**
  - **Chosen: a typed in-house dictionary.** `en` is the source, and `ru` and `uz` are typed as `Messages` (the same shape), so a missing key fails `tsc`. It adds nothing to the download.
  - `i18next` + `react-i18next` (about 60 KB) was rejected as too heavy.
  - `rosetta` (300 B) was rejected because it can't check keys.
- **Tour:**
  - **Chosen:** a modal stepper built on the existing `Modal`.
  - A coach-mark overlay pointing at real elements was rejected: it's fragile across the phone and desktop layouts.

## Left to the builder

- The exact wording of the translations.
- The tour's icons, which use lucide icons.
- Which grey tokens get brightened, as long as the change stays limited to secondary text.
