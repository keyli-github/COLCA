import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { diaLima } from '@colca/reglas';
import pg from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { leerEntorno } from '../src/comun/entorno.js';

let app: INestApplication;
let dueno: pg.Pool;
const hoy = () => diaLima(new Date());

beforeAll(async () => {
  dueno = new pg.Pool({ connectionString: process.env.DATABASE_URL_PRUEBA_DUENO });
  app = await crearApp(leerEntorno({ NODE_ENV: 'test', DATABASE_URL: process.env.DATABASE_URL_PRUEBA, DEV_LOGIN: '1' }));
  await app.listen(0); // un puerto real: supertest abriría uno por cada petición simultánea
});
afterAll(async () => { await app?.close(); await dueno?.end(); });

/** Pase lo que pase en una prueba, el stock tiene que ser la suma del kardex y el cobro, el total. */
afterEach(async () => {
  const stock = await dueno.query(`
    SELECT e.producto_id FROM existencias e LEFT JOIN movimientos_stock m USING (local_id, producto_id)
    GROUP BY e.local_id, e.producto_id, e.stock_mil HAVING e.stock_mil <> coalesce(sum(m.cantidad_mil), 0)`);
  expect(stock.rows).toEqual([]);
  const dinero = await dueno.query(`
    SELECT v.id FROM ventas v
    WHERE v.total_c <> (SELECT sum(subtotal_c) FROM venta_items WHERE venta_id = v.id) OR v.total_c <> (SELECT sum(monto_c) FROM cobros WHERE venta_id = v.id)`);
  expect(dinero.rows).toEqual([]);
});

async function entrar() {
  const agente = request.agent(app.getHttpServer());
  await agente.post('/api/cuentas/entrar-prueba').send({ correo: `${randomUUID()}@prueba.pe` }).expect(204);
  return { agente, id: (await agente.get('/api/cuentas/yo')).body.usuario.id as string };
}
async function tienda() {
  const persona = await entrar();
  const id = randomUUID();
  await persona.agente.post('/api/negocios').send({ id, nombre: 'Bodega', rubro: 'bodega', modo: 'simple', metodos: ['efectivo'] }).expect(200);
  const ruta = `/api/negocios/${id}`;
  const producto = async (cambios = {}) => {
    const p = { id: randomUUID(), nombre: `Producto ${randomUUID()}`, unidad: 'u', precioC: 200, costoC: 150, stockMil: 100_000, ...cambios };
    await persona.agente.post(`${ruta}/productos`).send(p).expect(200);
    return p;
  };
  const stock = async (pid: string) => (await persona.agente.get(`${ruta}/productos`)).body.find((p: { id: string }) => p.id === pid).stockMil;
  const conRol = async (rol: string) => {
    const otra = await entrar();
    await dueno.query('INSERT INTO miembros (negocio_id, usuario_id, rol) VALUES ($1, $2, $3)', [id, otra.id, rol]);
    return otra.agente;
  };
  const revisiones = async () => (await persona.agente.get(`${ruta}/revisiones`).expect(200)).body;
  return { ...persona, negocioId: id, ruta, ventas: `${ruta}/ventas`, producto, stock, conRol, revisiones };
}
type P = { id: string; nombre: string; unidad: string; precioC: number };
const item = (p: P, cantidadMil = 1000) => ({ productoId: p.id, nombre: p.nombre, unidad: p.unidad, cantidadMil, precioC: p.precioC });
const venta = (items: object[], cambios = {}) => ({ id: randomUUID(), hecha: new Date().toISOString(), sinSenal: false, metodo: 'efectivo', items, ...cambios });

describe('vender', () => {
  it('descuenta stock y guarda el total; con kilos también', async () => {
    const t = await tienda();
    const arroz = await t.producto({ precioC: 450, unidad: 'kg' });
    const r = await t.agente.post(t.ventas).send(venta([item(arroz, 1500)], { recibidoC: 1000 })).expect(200);
    expect(r.body.totalC).toBe(675);
    expect(await t.stock(arroz.id)).toBe(98_500);
    const dia = await t.agente.get(`${t.ventas}?dia=${hoy()}`).expect(200);
    expect(dia.body).toMatchObject({ totalC: 675, ventas: [{ totalC: 675, metodo: 'efectivo' }] });
  });

  it('venta rápida por monto: no toca el stock', async () => {
    const t = await tienda();
    const r = await t.agente.post(t.ventas).send(venta([{ productoId: null, nombre: 'Varios', unidad: 'u', cantidadMil: 1000, precioC: 250 }])).expect(200);
    expect(r.body.totalC).toBe(250);
  });

  it('una venta de 200 productos distintos', async () => {
    const t = await tienda();
    const filas = Array.from({ length: 200 }, (_, i) => ({ id: randomUUID(), nombre: `P ${i}`, unidad: 'u', precioC: 100, stockMil: 5000 }));
    await t.agente.post(`${t.ruta}/productos/importar`).send({ filas }).expect(200);
    const r = await t.agente.post(t.ventas).send(venta(filas.map((p) => item(p)))).expect(200);
    expect(r.body).toMatchObject({ totalC: 20_000 });
    expect(r.body.items).toHaveLength(200);
  });

  it('la misma venta enviada 5 veces a la vez se guarda una', async () => {
    const t = await tienda();
    const p = await t.producto();
    const v = venta([item(p)]);
    const r = await Promise.all(Array.from({ length: 5 }, () => t.agente.post(t.ventas).send(v)));
    expect(r.map((x) => x.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await t.stock(p.id)).toBe(99_000);
  });

  it('50 ventas a la vez de los mismos productos, en distinto orden, entran todas', async () => {
    const t = await tienda();
    const [a, b] = [await t.producto(), await t.producto()];
    const r = await Promise.all(Array.from({ length: 50 }, (_, i) => t.agente.post(t.ventas).send(venta(i % 2 ? [item(a), item(b)] : [item(b), item(a)]))));
    expect(r.filter((x) => x.status !== 200).map((x) => x.body)).toEqual([]);
    expect([await t.stock(a.id), await t.stock(b.id)]).toEqual([50_000, 50_000]);
  });

  it('sin stock igual se vende y queda en negativo', async () => {
    const t = await tienda();
    const p = await t.producto({ stockMil: 0 });
    await t.agente.post(t.ventas).send(venta([item(p)])).expect(200);
    expect(await t.stock(p.id)).toBe(-1000);
  });
});

describe('cuando el catálogo cambió', () => {
  const editar = (p: object, cambios: object) => ({ ...p, activo: true, ...cambios });

  it('con señal pide confirmar y no guarda; sin señal guarda el precio cobrado y avisa', async () => {
    const t = await tienda();
    const p = await t.producto({ precioC: 200 });
    await t.agente.put(`${t.ruta}/productos/${p.id}`).send(editar(p, { precioC: 300 })).expect(200);
    const v = venta([item(p)]);
    const r = await t.agente.post(t.ventas).send(v).expect(409);
    expect(r.body.codigo).toBe('catalogo_cambio');
    expect(await t.stock(p.id)).toBe(100_000);

    const tarde = await t.agente.post(t.ventas).send({ ...v, sinSenal: true }).expect(200);
    expect(tarde.body.totalC).toBe(200);
    const avisos = await t.revisiones();
    expect(avisos).toMatchObject([{ ventaId: v.id, motivo: 'precio' }]);
    expect(avisos[0].detalle[0]).toContain('S/ 2.00');
    expect(avisos[0].detalle[0]).toContain('S/ 3.00');
    await t.agente.post(`${t.ruta}/revisiones/${avisos[0].id}/resolver`).expect(204);
    expect(await t.revisiones()).toEqual([]);
  });

  it('sin señal guarda también un producto quitado o desconocido', async () => {
    const t = await tienda();
    const p = await t.producto();
    await t.agente.put(`${t.ruta}/productos/${p.id}`).send(editar(p, { activo: false })).expect(200);
    await t.agente.post(t.ventas).send(venta([item(p)])).expect(409);
    await t.agente.post(t.ventas).send(venta([item(p), item({ ...p, id: randomUUID(), nombre: 'Fantasma' })], { sinSenal: true })).expect(200);
    expect(await t.revisiones()).toMatchObject([{ motivo: 'producto' }]);
  });

  it('una venta de ayer queda en ayer; un reloj adelantado usa la hora de llegada y avisa', async () => {
    const t = await tienda();
    const p = await t.producto();
    const ayer = new Date(Date.now() - 86_400_000);
    await t.agente.post(t.ventas).send(venta([item(p)], { sinSenal: true, hecha: ayer.toISOString() })).expect(200);
    expect((await t.agente.get(`${t.ventas}?dia=${diaLima(ayer)}`)).body.ventas).toHaveLength(1);
    expect(await t.revisiones()).toEqual([]);
    await t.agente.post(t.ventas).send(venta([item(p)], { sinSenal: true, hecha: '2031-01-01T00:00:00Z' })).expect(200);
    expect((await t.agente.get(`${t.ventas}?dia=${hoy()}`)).body.ventas).toHaveLength(1);
    expect(await t.revisiones()).toMatchObject([{ motivo: 'hora' }]);
  });

  it('descartar deja constancia, salvo que la venta sí se haya guardado', async () => {
    const t = await tienda();
    const p = await t.producto();
    const v = venta([item(p)], { sinSenal: true });
    await t.agente.post(`${t.ventas}/descartar`).send({ venta: v, motivo: '' }).expect(400);
    await t.agente.post(`${t.ventas}/descartar`).send({ venta: v, motivo: 'era una prueba' }).expect(204);
    expect((await t.revisiones())[0].detalle[0]).toContain('era una prueba');
    const guardada = venta([item(p)]);
    await t.agente.post(t.ventas).send(guardada).expect(200);
    await t.agente.post(`${t.ventas}/descartar`).send({ venta: guardada, motivo: 'duplicada' }).expect(204);
    expect(await t.revisiones()).toHaveLength(1);
  });
});

describe('anular y ajustar', () => {
  it('anular 5 veces a la vez devuelve el stock una sola vez', async () => {
    const t = await tienda();
    const p = await t.producto();
    const v = venta([item(p, 3000)]);
    await t.agente.post(t.ventas).send(v).expect(200);
    await Promise.all(Array.from({ length: 5 }, () => t.agente.post(`${t.ventas}/${v.id}/anular`).send({}).expect(200)));
    expect(await t.stock(p.id)).toBe(100_000);
    expect((await t.agente.get(`${t.ventas}?dia=${hoy()}`)).body).toMatchObject({ totalC: 0, ventas: [{ anulada: true }] });
  });

  it('un ajuste repetido cuenta una vez y el kardex lo muestra', async () => {
    const t = await tienda();
    const p = await t.producto();
    const ajuste = { id: randomUUID(), contadoMil: 42_000, motivo: 'conteo' };
    await Promise.all(Array.from({ length: 5 }, () => t.agente.post(`${t.ruta}/productos/${p.id}/ajustes`).send(ajuste).expect(200)));
    expect(await t.stock(p.id)).toBe(42_000);
    const k = await t.agente.get(`${t.ruta}/productos/${p.id}/movimientos`).expect(200);
    expect(k.body.map((m: { tipo: string; cantidadMil: number }) => [m.tipo, m.cantidadMil])).toEqual([['ajuste', -58_000], ['inicial', 100_000]]);
  });

  it('el servidor no puede editar ni borrar lo que ya pasó', async () => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL_PRUEBA });
    await c.connect();
    for (const sql of ['UPDATE ventas SET total_c = 0', 'DELETE FROM ventas', 'UPDATE movimientos_stock SET cantidad_mil = 0', 'DELETE FROM cobros', 'UPDATE venta_items SET precio_c = 0']) {
      await expect(c.query(sql), sql).rejects.toThrow(/permission denied/);
    }
    await c.end();
  });
});

describe('importar', () => {
  it('repetir el envío no duplica stock y lo que ya estaba no cambia', async () => {
    const t = await tienda();
    const p = await t.producto({ nombre: 'Leche', precioC: 400 });
    const filas = [{ id: randomUUID(), nombre: 'Atún', unidad: 'u', precioC: 650, stockMil: 12_000 }, { id: randomUUID(), nombre: 'LECHE', unidad: 'u', precioC: 1 }];
    for (let i = 0; i < 2; i++) {
      const r = await t.agente.post(`${t.ruta}/productos/importar`).send({ filas }).expect(200);
      expect(r.body).toEqual({ creados: 1, yaEstaban: ['LECHE'] });
    }
    expect(await t.stock(filas[0]!.id)).toBe(12_000);
    expect((await t.agente.get(`${t.ruta}/productos`)).body.find((x: P) => x.id === p.id).precioC).toBe(400);
  });
});

describe('quién puede', () => {
  it('cada rol llega solo a lo suyo, y otro negocio a nada', async () => {
    const t = await tienda();
    const p = await t.producto();
    const ajena = await tienda();
    const roles = { encargado: await t.conRol('encargado'), cajero: await t.conRol('cajero'), lector: await t.conRol('lector'), ajeno: ajena.agente };
    const motivo = 'prueba';
    const rutas: [string, 'get' | 'post' | 'put', string, () => object, number[]][] = [
      //                                                                                        encargado, cajero, lector, ajeno
      ['vender', 'post', t.ventas, () => venta([item(p)]), [200, 200, 403, 404]],
      ['ver el día', 'get', `${t.ventas}?dia=${hoy()}`, () => ({}), [200, 200, 200, 404]],
      ['anular', 'post', `${t.ventas}/${randomUUID()}/anular`, () => ({ motivo }), [404, 403, 403, 404]],
      ['descartar', 'post', `${t.ventas}/descartar`, () => ({ motivo, venta: venta([item(p)]) }), [204, 204, 403, 404]],
      ['por revisar', 'get', `${t.ruta}/revisiones`, () => ({}), [200, 403, 403, 404]],
      ['resolver', 'post', `${t.ruta}/revisiones/${randomUUID()}/resolver`, () => ({}), [204, 403, 403, 404]],
      ['crear producto', 'post', `${t.ruta}/productos`, () => ({ ...p, id: randomUUID(), nombre: randomUUID() }), [200, 403, 403, 404]],
      ['importar', 'post', `${t.ruta}/productos/importar`, () => ({ filas: [{ ...p, id: randomUUID(), nombre: randomUUID() }] }), [200, 403, 403, 404]],
      ['editar', 'put', `${t.ruta}/productos/${p.id}`, () => ({ ...p, activo: true }), [200, 403, 403, 404]],
      ['ajustar', 'post', `${t.ruta}/productos/${p.id}/ajustes`, () => ({ id: randomUUID(), contadoMil: 1000, motivo }), [200, 403, 403, 404]],
      ['kardex', 'get', `${t.ruta}/productos/${p.id}/movimientos`, () => ({}), [200, 403, 403, 404]],
    ];
    for (const [que, metodo, ruta, datos, esperado] of rutas) {
      const estados = [];
      for (const agente of Object.values(roles)) {
        const r = agente[metodo](ruta);
        estados.push((await (metodo === 'get' ? r : r.send(datos()))).status);
      }
      expect(estados, que).toEqual(esperado);
      expect((await request(app.getHttpServer())[metodo](ruta)).status, `${que} sin sesión`).toBe(401);
    }
  });

  it('el cajero ve solo sus ventas y sin el total del día; el encargado anula con motivo', async () => {
    const t = await tienda();
    const p = await t.producto();
    const v = venta([item(p)]);
    await t.agente.post(t.ventas).send(v).expect(200);
    const cajero = await t.conRol('cajero');
    await cajero.post(t.ventas).send(venta([item(p)])).expect(200);
    const dia = (await cajero.get(`${t.ventas}?dia=${hoy()}`)).body;
    expect(dia.ventas).toHaveLength(1);
    expect(dia).not.toHaveProperty('totalC');
    const encargado = await t.conRol('encargado');
    await encargado.post(`${t.ventas}/${v.id}/anular`).send({}).expect(400);
    await encargado.post(`${t.ventas}/${v.id}/anular`).send({ motivo: 'se equivocó' }).expect(200);
  });
});
