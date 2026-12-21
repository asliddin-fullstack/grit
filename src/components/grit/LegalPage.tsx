import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** Where people can reach the developer about privacy or the terms. */
export const CONTACT_URL = "https://github.com/asliddin-fullstack/grit/issues";
export const LEGAL_UPDATED = "21 December 2026";

/** Shared layout for the public Privacy Policy and Terms of Service pages. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-dota-bg px-4 py-10">
      <article className="mx-auto max-w-2xl bg-dota-panel/60 border border-dota-border rounded-lg p-6 sm:p-10 text-sm leading-relaxed text-stone-300 [&_h2]:font-display [&_h2]:text-dota-gold [&_h2]:tracking-wider [&_h2]:text-base [&_h2]:mt-8 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ul]:mb-3 [&_p]:mb-3 [&_a]:text-dota-gold [&_a]:underline">
        <Link to="/auth" className="text-xs uppercase tracking-widest text-stone-400 no-underline">
          ← Grit
        </Link>
        <h1 className="mt-4 font-display text-3xl text-dota-gold tracking-wider">{title}</h1>
        <p className="text-xs text-stone-400">Last updated: {LEGAL_UPDATED}</p>
        {children}
        <p className="mt-10 text-xs text-stone-400">
          Questions? <a href={CONTACT_URL}>Contact us</a>. See also the{" "}
          <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms of Service</Link>.
        </p>
      </article>
    </div>
  );
}
