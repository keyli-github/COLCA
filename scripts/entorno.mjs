import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const raiz = fileURLToPath(new URL('..', import.meta.url));

/** En tu PC lee .env y lo crea desde el ejemplo. En GitHub las variables ya vienen puestas. */
export function cargarEntorno() {
  if (process.env.COLCA_BD_EXTERNA) return;
  if (!existsSync(raiz + '.env')) copyFileSync(raiz + '.env.example', raiz + '.env');
  process.loadEnvFile(raiz + '.env');
}
