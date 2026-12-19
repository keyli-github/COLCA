/// <reference lib="webworker" />
import { NetworkOnly, type PrecacheEntry, Serwist, type SerwistGlobalConfig } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

// Las pantallas del mostrador y sus archivos quedan en el celular, y abren desde ahí con o sin señal.
// Las respuestas de /api no se guardan aquí: son datos privados y viven en la base local (src/lib/local.ts).
new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // La versión nueva entra al cerrar la app, nunca en medio de una venta.
  skipWaiting: false,
  clientsClaim: true,
  runtimeCaching: [{ matcher: ({ request }) => request.mode === 'navigate', handler: new NetworkOnly() }],
  fallbacks: { entries: [{ url: '/sin-conexion', matcher: ({ request }) => request.mode === 'navigate' }] },
}).addEventListeners();
