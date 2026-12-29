/* Service worker del panel. No guarda páginas en caché: el panel muestra datos privados que tienen que estar al día. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
