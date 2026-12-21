import { createFileRoute } from "@tanstack/react-router";
import { CONTACT_URL, LegalPage } from "@/components/aegis/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Grit" },
      { name: "description", content: "What Grit collects, why, and how to delete it." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p className="mt-6">
        Grit is a habit tracker run by an independent developer. This page explains what we collect
        when you use Grit at grit.uz, why, and how you can delete it. We do not sell your data, show
        ads, or use analytics or tracking cookies.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details.</strong> Your email address. If you sign in with Google, we also
          receive your name and profile picture from Google. We never see your Google password.
        </li>
        <li>
          <strong>What you enter in the app.</strong> Your hero name, habits and check-ins, quests,
          goals, books, focus sessions, notes, rewards and settings. If you use the nutrition
          tracker, this includes the food and body-weight numbers you type in.
        </li>
        <li>
          <strong>Images you upload</strong>, such as an avatar or a book cover.
        </li>
        <li>
          <strong>Technical logs.</strong> Our hosting provider records basic request data (such as
          IP address, browser type and time) to run and protect the service.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <p>
        Only to run Grit: to sign you in, save your progress and sync it across your devices, and
        keep the service secure. We do not use your data for advertising or profiling.
      </p>

      <h2>Where it is stored</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores your account, progress and images, on servers in
          Frankfurt, Germany. It also sends sign-in link emails.
        </li>
        <li>
          <strong>Cloudflare</strong> hosts the website and keeps the technical logs.
        </li>
        <li>
          <strong>Google</strong> handles sign-in, only if you choose "Continue with Google".
        </li>
      </ul>
      <p>
        Uploaded images are stored at an unguessable web address. Anyone who has that exact address
        can open the image, so do not upload pictures you want to keep private.
      </p>
      <p>
        Your browser also keeps a copy of your progress and your sign-in session in local storage,
        so the app works offline. Signing out removes them.
      </p>

      <h2>How long we keep it, and deleting it</h2>
      <p>
        We keep your data while you have an account. You can delete everything at any time in{" "}
        <strong>Settings → Profile → Delete account</strong>. This permanently removes your account,
        your progress and your uploaded images. Technical logs are kept by our providers for a
        limited time and then deleted.
      </p>

      <h2>Your rights</h2>
      <p>
        You can see and change your data in the app, and delete it as described above. For any other
        request, such as a copy of your data, <a href={CONTACT_URL}>contact us</a>.
      </p>

      <h2>Children</h2>
      <p>Grit is not meant for children under 13, and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we will update the date at the top of this page. Big changes will
        also be announced in the app.
      </p>
    </LegalPage>
  );
}
