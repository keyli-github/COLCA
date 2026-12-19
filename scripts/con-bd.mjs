/**
 * Ejecuta un comando con PostgreSQL encendido: node scripts/con-bd.mjs turbo run dev
 * Si ya hay uno encendido lo usa; si no, enciende el de .datos/ y lo apaga al terminar.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import EmbeddedPostgres from 'embedded-postgres';
import { cargarEntorno, raiz } from './entorno.mjs';
import { prepararBd } from './preparar-bd.mjs';

cargarEntorno();
const url = new URL(process.env.DATABASE_URL_DUENO);

const encendido = () => new Promise((listo) => {
  const s = connect(Number(url.port), url.hostname);
  s.once('connect', () => { s.destroy(); listo(true); });
  s.once('error', () => listo(false));
});

let propio = null;
if (!process.env.COLCA_BD_EXTERNA && !(await encendido())) {
  propio = new EmbeddedPostgres({
    databaseDir: raiz + '.datos/pg', port: Number(url.port), user: url.username, password: url.password,
    persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {}, onError: (e) => { if (e) console.error(String(e)); },
  });
  if (!existsSync(raiz + '.datos/pg/PG_VERSION')) await propio.initialise();
  await propio.start();
}

let codigo = 1;
try {
  await prepararBd();
  const hijo = spawn(process.argv.slice(2).join(' '), { shell: true, stdio: 'inherit', cwd: raiz });
  // Ctrl+C llega también al hijo: se espera a que termine para apagar la base.
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => {});
  codigo = await new Promise((fin) => hijo.on('exit', (c) => fin(c ?? 1)));
} catch (e) {
  console.error(e.message);
} finally {
  await propio?.stop();
}
process.exitCode = codigo;
