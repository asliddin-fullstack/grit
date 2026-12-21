import type { Message } from "./index";

/** English: the source of every key. Placeholders look like {name}; counts use {n}. */
export const en = {
  "app.tagline": "Build habits that stick",

  "nav.dashboard": "Dashboard",
  "nav.quests": "Quest Log",
  "nav.habits": "Habits",
  "nav.library": "Library",
  "nav.shop": "Shop",
  "nav.timer": "Focus Timer",
  "nav.trophies": "Trophy Wall",

  "lang.title": "Interface language",
  "lang.hint": "Switches instantly. Your hero, habit and book names stay as you wrote them.",
  "lang.choose": "Language",

  "auth.subtitle": "Sign in to forge your hero. Your progress is saved to your account.",
  "auth.google": "Continue with Google",
  "auth.googleBusy": "Opening Google…",
  "auth.or": "or",
  "auth.emailLabel": "Email address",
  "auth.sendLink": "Email me a sign-in link",
  "auth.sending": "Sending link…",
  "auth.sent": "Check your inbox. We sent a sign-in link to {email}.",
  "auth.openHere": "Open it in this browser to finish signing in.",
  "auth.otherEmail": "Use a different email",
  "auth.agree": "By continuing, you agree to the {terms} and {privacy}.",
  "auth.terms": "Terms of Service",
  "auth.privacy": "Privacy Policy",
  "auth.err.linkExpired":
    "This sign-in link has expired or was opened in a different browser. Request a new one.",
  "auth.err.generic": "Sign-in failed. Please try again.",
  "auth.err.cancelled": "Sign-in was cancelled.",
  "auth.err.signupDisabled": "New sign-ups are currently disabled.",
  "auth.err.confirmEmail": "Please confirm your email address first.",
  "auth.err.banned": "This account has been disabled.",
  "auth.err.google": "Google sign-in failed",
  "auth.err.send": "Could not send the sign-in link",
} satisfies Record<string, Message>;
