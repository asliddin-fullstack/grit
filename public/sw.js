// Grit service worker: shows daily habit reminders and makes the app installable.
// It caches nothing, so a new deploy is always picked up on the next load.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = { title: "Grit", body: "Time to check in on today's habits." };
  try {
    if (event.data) msg = { ...msg, ...event.data.json() };
  } catch {
    // Not JSON: keep the default text.
  }
  event.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: "/manifest-icon-192.png",
      badge: "/manifest-icon-192.png",
      tag: "grit-daily",
      renotify: true,
      data: { url: "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
