/** Compila la web apuntando al servidor de pruebas y la abre, como en producción. */
import { execSync } from 'node:child_process';

const [web, api] = process.argv.slice(2);
const env = { ...process.env, API_URL: `http://localhost:${api}`, COLCA_SALIDA: '.next-pruebas' };
execSync('next build', { stdio: 'inherit', env });
execSync(`next start --port ${web}`, { stdio: 'inherit', env });
