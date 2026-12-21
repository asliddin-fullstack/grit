import { createFileRoute } from "@tanstack/react-router";
import { CONTACT_URL, LegalPage } from "@/components/aegis/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Grit" },
      { name: "description", content: "The rules for using Grit." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p className="mt-6">
        These terms apply when you use Grit at grit.uz. By creating an account or using the app, you
        agree to them. If you do not agree, please do not use Grit.
      </p>

      <h2>The service</h2>
      <p>
        Grit is a free habit tracker that turns your real-life progress into game-style levels and
        rewards. It is provided by an independent developer. We may add, change or remove features,
        and we may stop the service. If we plan to shut Grit down, we will tell you in advance where
        we can.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least 13 years old to use Grit.</li>
        <li>Keep access to your email or Google account safe; it is how you sign in.</li>
        <li>You are responsible for what happens in your account.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        Everything you enter or upload stays yours. You give us permission to store and show it to
        you only so we can run the app. You can delete it at any time with{" "}
        <strong>Settings → Profile → Delete account</strong>.
      </p>

      <h2>Acceptable use</h2>
      <p>Please do not:</p>
      <ul>
        <li>upload anything illegal, or content you have no right to share;</li>
        <li>try to access other people's accounts or data;</li>
        <li>attack, overload, or try to break the service or its security;</li>
        <li>use automated tools to scrape or abuse the service.</li>
      </ul>
      <p>We may suspend or delete accounts that break these rules.</p>

      <h2>Rewards are not real money</h2>
      <p>
        XP, levels, coins, ranks and trophies in Grit are just for motivation. They have no cash
        value and cannot be exchanged or transferred.
      </p>

      <h2>No warranty</h2>
      <p>
        Grit is provided "as is". We work to keep it reliable and your data safe, but we cannot
        promise it will always be available or free of errors. Grit is not medical or nutrition
        advice; talk to a professional about your health.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        As far as the law allows, we are not liable for indirect losses, or for lost data or
        progress, that come from using or being unable to use Grit.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. We will change the date at the top, and announce big changes in
        the app. If you keep using Grit after a change, you accept the new terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms? <a href={CONTACT_URL}>Contact us</a>.
      </p>
    </LegalPage>
  );
}
