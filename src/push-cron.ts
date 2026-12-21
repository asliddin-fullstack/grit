// Nitro plugin: on the Worker's cron trigger (wrangler.jsonc "triggers"), send each device whose
// reminder time has come its daily "check in" notification.
//
// The database picks and marks the due reminders itself (claim_due_push_reminders), guarded by a
// shared secret, so this Worker holds no service-role key and never sees anyone's hero data.
// Secrets (wrangler secret put): VAPID_PRIVATE_KEY, PUSH_CRON_SECRET.
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";
import { definePlugin } from "nitro";

type Lang = "en" | "ru" | "uz";
interface Due {
  endpoint: string;
  p256dh: string;
  auth: string;
  lang: Lang;
}
interface Env {
  VAPID_PRIVATE_KEY?: string;
  PUSH_CRON_SECRET?: string;
}

const MESSAGE: Record<Lang, { title: string; body: string }> = {
  en: { title: "Grit", body: "Time to check in: tick off today's habits and keep your streak." },
  ru: { title: "Grit", body: "Пора отметиться: отметьте сегодняшние привычки и сохраните серию." },
  uz: {
    title: "Grit",
    body: "Belgilash vaqti: bugungi odatlarni belgilang va ketma-ketlikni saqlang.",
  },
};

async function rpc(name: string, body: unknown): Promise<Response> {
  const url = import.meta.env.VITE_SUPABASE_URL as string;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  return fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function sendDueReminders(env: Env): Promise<{ sent: number; dropped: number }> {
  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!env.VAPID_PRIVATE_KEY || !env.PUSH_CRON_SECRET || !publicKey) {
    console.warn("push reminders: missing VAPID or cron secret, skipping");
    return { sent: 0, dropped: 0 };
  }
  const res = await rpc("claim_due_push_reminders", { p_secret: env.PUSH_CRON_SECRET });
  if (!res.ok) {
    console.error("push reminders: claim failed", res.status, await res.text());
    return { sent: 0, dropped: 0 };
  }
  const due = (await res.json()) as Due[];
  const vapid = { subject: "https://grit.uz", publicKey, privateKey: env.VAPID_PRIVATE_KEY };
  let sent = 0;
  let dropped = 0;
  await Promise.all(
    due.map(async (d) => {
      const subscription: PushSubscription = {
        endpoint: d.endpoint,
        expirationTime: null,
        keys: { p256dh: d.p256dh, auth: d.auth },
      };
      try {
        const payload = await buildPushPayload(
          { data: JSON.stringify(MESSAGE[d.lang] ?? MESSAGE.en), options: { ttl: 60 * 60 } },
          subscription,
          vapid,
        );
        const r = await fetch(d.endpoint, payload);
        if (r.status === 404 || r.status === 410) {
          // The browser dropped this subscription: forget it.
          await rpc("drop_push_subscription", {
            p_secret: env.PUSH_CRON_SECRET,
            p_endpoint: d.endpoint,
          });
          dropped++;
        } else if (r.ok) sent++;
        else console.error("push reminders: push service said", r.status);
      } catch (e) {
        console.error("push reminders: send failed", e);
      }
    }),
  );
  return { sent, dropped };
}

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("cloudflare:scheduled", async ({ env }) => {
    const r = await sendDueReminders(env as Env);
    if (r.sent || r.dropped) console.log("push reminders", r);
  });
});
