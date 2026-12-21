// Daily reminders on this device: Web Push subscription stored in public.push_subscriptions.
// The Worker's cron (src/push-cron.ts) sends them; public/sw.js shows them.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Lang } from "@/lib/i18n";

export type PushSupport = "ok" | "unsupported" | "needs-install" | "denied";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/** Times offered for the reminder: every half hour. */
export const REMINDER_TIMES = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, "0");
  return `${h}:${i % 2 ? "30" : "00"}`;
});

export function registerServiceWorker(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // Reminders and install simply stay unavailable.
  });
}

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined" || !VAPID_PUBLIC_KEY) return "unsupported";
  // iPhone and iPad only allow notifications for apps added to the Home Screen.
  if (isIos() && !isStandalone()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** The reminder time saved for this device, or null when reminders are off here. */
export async function deviceReminder(): Promise<string | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  const { data } = await supabase
    .from("push_subscriptions")
    .select("remind_at")
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  return data?.remind_at ?? null;
}

/** Asks for permission if needed, subscribes this device and saves the time. */
export async function enableReminder(time: string, lang: Lang): Promise<"ok" | "denied" | "error"> {
  if (pushSupport() !== "ok" || !VAPID_PUBLIC_KEY) return "error";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  try {
    registerServiceWorker();
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
      }));
    const json = sub.toJSON();
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        endpoint: sub.endpoint,
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
        remind_at: time,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        lang,
        last_sent_on: null,
      },
      { onConflict: "endpoint" },
    );
    return error ? "error" : "ok";
  } catch {
    return "error";
  }
}

export async function disableReminder(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Keeps the reminder text in the language the app is shown in. */
export async function syncReminderLang(lang: Lang): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (sub)
      await supabase.from("push_subscriptions").update({ lang }).eq("endpoint", sub.endpoint);
  } catch {
    // Best effort.
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredInstall: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstall = e as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferredInstall = null;
    installListeners.forEach((l) => l());
  });
}

/** "prompt": the browser can install now; "ios": show Share → Add to Home Screen; null: hide. */
export function useInstall(): { kind: "prompt" | "ios" | null; install: () => Promise<void> } {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    installListeners.add(l);
    return () => {
      installListeners.delete(l);
    };
  }, []);
  const installed = typeof window !== "undefined" && isStandalone();
  const kind = installed
    ? null
    : deferredInstall
      ? "prompt"
      : typeof navigator !== "undefined" && isIos()
        ? "ios"
        : null;
  return {
    kind,
    install: async () => {
      if (!deferredInstall) return;
      await deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
      installListeners.forEach((l) => l());
    },
  };
}
