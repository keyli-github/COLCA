import { withSerwist } from '@serwist/turbopack';

// La web y el servidor comparten dominio: el navegador solo habla con /api.
const api = process.env.API_URL ?? 'http://localhost:4000';

export default withSerwist({
  poweredByHeader: false,
  // Las pruebas compilan en otra carpeta para no pisar la de `pnpm dev`.
  distDir: process.env.COLCA_SALIDA ?? '.next',
  rewrites: async () => [{ source: '/api/:ruta*', destination: `${api}/api/:ruta*` }],
});
