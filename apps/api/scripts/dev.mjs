/** Compila al guardar y reinicia el servidor. */
import { spawn } from 'node:child_process';

const opciones = { shell: true, stdio: 'inherit' };
const procesos = [
  spawn('tsc -p tsconfig.build.json --watch --preserveWatchOutput', opciones),
  spawn('node --watch --watch-preserve-output dist/main.js', opciones),
];
for (const p of procesos) p.on('exit', (c) => { procesos.forEach((x) => x.kill()); process.exitCode = c ?? 0; });
