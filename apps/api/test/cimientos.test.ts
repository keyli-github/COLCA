import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { leerEntorno } from '../src/comun/entorno.js';

const url = process.env.DATABASE_URL_PRUEBA!;
const entorno = { NODE_ENV: 'test', DATABASE_URL: url, DEV_LOGIN: '1' };

let app: INestApplication;
let dueno: pg.Pool;
let servidor: pg.Pool;

beforeAll(async () => {
  dueno = new pg.Pool({ connectionString: process.env.DATABASE_URL_PRUEBA_DUENO });
  servidor = new pg.Pool({ connectionString: url });
  await dueno.query('TRUNCATE usuarios, negocios CASCADE');
  app = await crearApp(leerEntorno(entorno));
  await app.init();
});
afterAll(async () => {
  await app?.close();
  await Promise.all([dueno?.end(), servidor?.end()]);
});

async function entrar(correo = `${randomUUID()}@prueba.pe`) {
  const agente = request.agent(app.getHttpServer());
  await agente.post('/api/cuentas/entrar-prueba').send({ correo }).expect(204);
  const yo = await agente.get('/api/cuentas/yo').expect(200);
  return { agente, id: yo.body.usuario.id as string };
}
const datosNegocio = (id: string = randomUUID()) => ({ id, nombre: 'Bodega de prueba', rubro: 'bodega', modo: 'simple', metodos: ['efectivo', 'yape'] });
const datosProducto = (cambios = {}) => ({ id: randomUUID(), nombre: 'Arroz 1 kg', unidad: 'u', precioC: 450, costoC: 380, ...cambios });

async function conNegocio() {
  const persona = await entrar();
  const negocio = datosNegocio();
  await persona.agente.post('/api/negocios').send(negocio).expect(200);
  return { ...persona, negocioId: negocio.id, productos: `/api/negocios/${negocio.id}/productos` };
}

describe('recorrido mínimo', () => {
  it('entrar, crear negocio, crear producto y verlo', async () => {
    const { agente, productos } = await conNegocio();
    const yo = await agente.get('/api/cuentas/yo').expect(200);
    expect(yo.body.negocios).toMatchObject([{ nombre: 'Bodega de prueba', rol: 'dueno', metodos: ['efectivo', 'yape'] }]);
    const p = datosProducto();
    await agente.post(productos).send(p).expect(200);
    expect((await agente.get(productos).expect(200)).body).toEqual([{ ...p, codigoBarras: null, categoria: null, stockMil: 0, stockMinMil: 0, activo: true }]);
  });

  it('salir cierra la sesión también en el servidor', async () => {
    const { agente } = await entrar();
    const entrada = await agente.post('/api/cuentas/entrar-prueba').send({ correo: 'salir@prueba.pe' });
    const cookie = String(entrada.headers['set-cookie']).split(';')[0]!;
    await request(app.getHttpServer()).get('/api/cuentas/yo').set('Cookie', cookie).expect(200);
    await agente.post('/api/cuentas/salir').expect(204);
    await request(app.getHttpServer()).get('/api/cuentas/yo').set('Cookie', cookie).expect(401);
  });

  it('una sesión vencida no entra', async () => {
    const { agente, id } = await entrar();
    await dueno.query("UPDATE sesiones SET vence = now() - interval '1 second' WHERE usuario_id = $1", [id]);
    await agente.get('/api/cuentas/yo').expect(401);
  });
});

describe('un envío repetido deja un solo registro', () => {
  it('el mismo producto enviado 5 veces a la vez', async () => {
    const { agente, productos } = await conNegocio();
    const p = datosProducto();
    const r = await Promise.all(Array.from({ length: 5 }, () => agente.post(productos).send(p)));
    expect(r.map((x) => x.status)).toEqual([200, 200, 200, 200, 200]);
    expect((await agente.get(productos)).body).toHaveLength(1);
  });

  it('el mismo negocio enviado 5 veces a la vez', async () => {
    const { agente } = await entrar();
    const n = datosNegocio();
    const r = await Promise.all(Array.from({ length: 5 }, () => agente.post('/api/negocios').send(n)));
    expect(r.map((x) => x.status)).toEqual([200, 200, 200, 200, 200]);
    expect((await agente.get('/api/cuentas/yo')).body.negocios).toHaveLength(1);
    expect((await dueno.query('SELECT 1 FROM locales WHERE negocio_id = $1', [n.id])).rowCount).toBe(1);
  });

  it('otro producto con el mismo nombre o código se rechaza con un mensaje claro', async () => {
    const { agente, productos } = await conNegocio();
    await agente.post(productos).send(datosProducto({ codigoBarras: '775001' })).expect(200);
    const nombre = await agente.post(productos).send(datosProducto({ nombre: ' ARROZ  1 KG' })).expect(409);
    expect(nombre.body.mensaje).toContain('Arroz 1 kg');
    const codigo = await agente.post(productos).send(datosProducto({ nombre: 'Otro', codigoBarras: '775001' })).expect(409);
    expect(codigo.body.mensaje).toContain('código de barras');
  });
});

describe('cada negocio ve solo lo suyo', () => {
  it('por la API: otro negocio responde 404 al leer y al escribir', async () => {
    const a = await conNegocio();
    const b = await conNegocio();
    await a.agente.post(a.productos).send(datosProducto()).expect(200);
    await b.agente.get(a.productos).expect(404);
    await b.agente.post(a.productos).send(datosProducto()).expect(404);
    expect((await b.agente.get(b.productos).expect(200)).body).toEqual([]);
  });

  it('no puede apropiarse de un negocio ni de un producto enviando su mismo id', async () => {
    const a = await conNegocio();
    const b = await conNegocio();
    const p = datosProducto();
    await a.agente.post(a.productos).send(p).expect(200);
    await b.agente.post('/api/negocios').send(datosNegocio(a.negocioId)).expect(409);
    await b.agente.post(b.productos).send({ ...p, nombre: 'Robado' }).expect(409);
    expect((await a.agente.get(a.productos)).body).toMatchObject([{ nombre: 'Arroz 1 kg' }]);
  });

  it('en la base: una consulta sin filtro no devuelve ni cambia datos de otro', async () => {
    const a = await conNegocio();
    const b = await conNegocio();
    await a.agente.post(a.productos).send(datosProducto()).expect(200);
    const c = await servidor.connect();
    try {
      for (const tabla of ['negocios', 'miembros', 'locales', 'productos']) {
        expect((await c.query(`SELECT * FROM ${tabla}`)).rowCount, `${tabla} sin negocio activo`).toBe(0);
      }
      await c.query('BEGIN');
      await c.query("SELECT set_config('app.negocio_id', $1, true), set_config('app.usuario_id', $2, true)", [b.negocioId, b.id]);
      expect((await c.query('SELECT * FROM productos')).rowCount).toBe(0);
      expect((await c.query('UPDATE productos SET precio_c = 1')).rowCount).toBe(0);
      expect((await c.query('SELECT id FROM negocios')).rows).toEqual([{ id: b.negocioId }]);
      await expect(c.query(
        "INSERT INTO productos (id, negocio_id, nombre, nombre_norm, unidad, precio_c) VALUES (gen_random_uuid(), $1, 'x', 'x', 'u', 1)",
        [a.negocioId])).rejects.toThrow(/row-level security/);
      await c.query('ROLLBACK');
    } finally {
      c.release();
    }
  });

  it('toda tabla con negocio_id tiene seguridad por fila y el servidor no puede saltársela', async () => {
    const sin = await dueno.query(`
      SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'negocio_id'
      WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace AND NOT c.relrowsecurity`);
    expect(sin.rows).toEqual([]);
    const rol = await servidor.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
    expect(rol.rows).toEqual([{ rolsuper: false, rolbypassrls: false }]);
  });
});

describe('permisos y datos', () => {
  it('sin sesión todo responde 401', async () => {
    const s = request(app.getHttpServer());
    await s.get('/api/cuentas/yo').expect(401);
    await s.post('/api/negocios').send(datosNegocio()).expect(401);
    await s.get(`/api/negocios/${randomUUID()}/productos`).expect(401);
  });

  it('el cajero ve productos sin costo y no puede crearlos', async () => {
    const a = await conNegocio();
    await a.agente.post(a.productos).send(datosProducto()).expect(200);
    const cajero = await entrar();
    await dueno.query("INSERT INTO miembros (negocio_id, usuario_id, rol) VALUES ($1, $2, 'cajero')", [a.negocioId, cajero.id]);
    const lista = await cajero.agente.get(a.productos).expect(200);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).not.toHaveProperty('costoC');
    await cajero.agente.post(a.productos).send(datosProducto({ nombre: 'Otro' })).expect(403);
  });

  it.each([{ precioC: 4.5 }, { precioC: -1 }, { precioC: 3_000_000_000 }, { nombre: '   ' }, { unidad: 'caja' }, { id: 'x' }])(
    'rechaza %o', async (cambio) => {
      const { agente, productos } = await conNegocio();
      const r = await agente.post(productos).send(datosProducto(cambio)).expect(400);
      expect(r.body.mensaje).toEqual(expect.any(String));
    });

  it('la entrada de prueba no existe si está apagada, y producción no arranca con ella', async () => {
    const otra = await crearApp(leerEntorno({ ...entorno, DEV_LOGIN: '' }));
    await otra.init();
    await request(otra.getHttpServer()).post('/api/cuentas/entrar-prueba').send({ correo: 'a@b.pe' }).expect(404);
    await otra.close();
    expect(() => leerEntorno({ ...entorno, NODE_ENV: 'production' })).toThrow(/DEV_LOGIN/);
  });
});
