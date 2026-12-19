import { defineConfig } from 'prisma/config';

// `generate` no necesita conexión; las migraciones usan el usuario dueño de las tablas.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL_DUENO ?? '' },
});
