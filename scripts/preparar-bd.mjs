/** Crea el rol del servidor y las bases si faltan, y aplica las migraciones. Se puede repetir. */
import { execSync } from 'node:child_process';
import pg from 'pg';
import { raiz } from './entorno.mjs';

export async function prepararBd() {
  const pares = [
    [process.env.DATABASE_URL_DUENO, process.env.DATABASE_URL],
    [process.env.DATABASE_URL_PRUEBA_DUENO, process.env.DATABASE_URL_PRUEBA],
  ];
  for (const [dueno, app] of pares) {
    if (!dueno || !app) throw new Error('Faltan variables DATABASE_URL en .env. Compáralo con .env.example.');
    const { username, password, pathname } = new URL(app);
    const base = pathname.slice(1);
    const admin = new URL(dueno);
    admin.pathname = '/postgres';
    const c = new pg.Client({ connectionString: admin.href });
    await c.connect();
    try {
      if (!(await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [username])).rowCount) {
        await c.query(`CREATE ROLE ${c.escapeIdentifier(username)} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD ${c.escapeLiteral(password)}`);
      }
      if (!(await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [base])).rowCount) {
        await c.query(`CREATE DATABASE ${c.escapeIdentifier(base)}`);
      }
    } finally {
      await c.end();
    }
    const prisma = (orden) => execSync(`pnpm --filter @colca/api exec prisma ${orden}`, {
      cwd: raiz, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, DATABASE_URL_DUENO: dueno, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    });
    try {
      prisma('migrate deploy');
      // Las tablas creadas por las migraciones y prisma/schema.prisma tienen que coincidir.
      prisma('migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code');
    } catch (e) {
      throw new Error(`La base ${base} no quedó al día.\n${e.stdout ?? ''}${e.stderr ?? ''}`, { cause: e });
    }
  }
}
