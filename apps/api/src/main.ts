import { crearApp } from './app.js';
import { leerEntorno } from './comun/entorno.js';

const entorno = leerEntorno(process.env);
const app = await crearApp(entorno);
await app.listen(entorno.PORT);
console.log(`Servidor de Colca en http://localhost:${entorno.PORT}/api`);
