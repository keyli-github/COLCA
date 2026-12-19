import { randomUUID } from 'node:crypto';
import { createSerwistRoute } from '@serwist/turbopack';

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: 'src/sw.ts',
  useNativeEsbuild: true,
  additionalPrecacheEntries: [{ url: '/sin-conexion', revision: randomUUID() }],
});
