/* Service worker del panel. No guarda páginas en caché: el panel muestra datos privados que tienen que estar al día. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let a = {};
  try {
    a = e.data.json();
  } catch {
    /* sin datos: se muestra el aviso genérico */
  }
  const silencioso = Boolean(a.silencioso);
  e.waitUntil(
    self.registration.showNotification(a.titulo || "Robots CRM", {
      body: a.texto || "Hay novedades en el panel",
      icon: "/panel-icon-192.png",
      badge: "/panel-badge.png",
      tag: a.tag || "panel",
      renotify: !silencioso, // un mensaje nuevo de la misma charla reemplaza al anterior y vuelve a sonar
      silent: silencioso,
      data: { url: a.url || "/panel/redes" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/panel/redes", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const abiertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const panel = abiertas.find((c) => /^\/(panel|admin)(\/|$)/.test(new URL(c.url).pathname));
      if (panel) {
        // Primero se mueve y después se enfoca: enfocar gasta el permiso del toque, y si la ventana
        // no se puede mover (pantallas de administración) hace falta para abrir una nueva.
        const movida = await panel.navigate(url.href).catch(() => null);
        if (movida) return void (await movida.focus().catch(() => {}));
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
