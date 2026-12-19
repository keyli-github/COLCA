import { randomUUID } from 'node:crypto';
import { createSerwistRoute } from '@serwist/turbopack';

const revision = randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: 'src/sw.ts',
  useNativeEsbuild: true,
  additionalPrecacheEntries: ['/vender', '/ventas', '/inventario', '/sin-conexion'].map((url) => ({ url, revision })),
});
