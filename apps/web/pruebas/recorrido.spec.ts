import { type BrowserContext, expect, type Page, test } from '@playwright/test';

const nuevoId = () => crypto.randomUUID();
const boton = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Cuenta y negocio nuevos, con sus productos. Deja la página en Vender. */
async function bodega(page: Page, productos: { nombre: string; precioC: number }[]) {
  const enviar = async (ruta: string, data: object) => {
    const r = await page.request.post(`/api${ruta}`, { data });
    expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true);
  };
  const negocio = `/negocios/${nuevoId()}`;
  await page.goto('/');
  await enviar('/cuentas/entrar-prueba', { correo: `${nuevoId()}@prueba.pe` });
  await enviar('/negocios', { id: negocio.split('/')[2], nombre: 'Bodega San José', ciudad: null, rubro: 'bodega', modo: 'simple', metodos: ['efectivo', 'yape', 'plin'] });
  const filas = productos.map((p) => ({ ...p, id: nuevoId(), unidad: 'u', stockMil: 50_000 }));
  if (filas.length) await enviar(`${negocio}/productos/importar`, { filas });
  await page.goto('/vender');
  await expect(page.getByRole('heading', { name: 'Vender' })).toBeVisible();
  return { negocio, filas };
}
const ventasDe = async (page: Page, negocio: string) =>
  ((await (await page.request.get(`/api${negocio}/ventas?dia=${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format()}`)).json()) as { ventas: { totalC: number; sinSenal: boolean }[]; totalC: number });

/** Deja la app guardada en el celular y corta la señal. */
async function sinSenal(page: Page, context: BrowserContext) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
}
const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'la pantalla no se desborda a los lados').toBe(0);

test('de la portada a la primera venta', async ({ page }, info) => {
  const foto = async (nombre: string) => {
    await sinDesborde(page);
    await page.screenshot({ path: `capturas/${info.project.name}-${nombre}.png` });
  };
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));

  await page.goto('/');
  await foto('00-portada');
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.getByLabel('Correo electrónico').fill(`${nuevoId()}@prueba.pe`);
  await foto('01-entrar');
  await boton(page, 'Entrar').click();
  await page.getByLabel('Nombre del negocio').fill('Bodega San José');
  await foto('02-negocio');
  await boton(page, 'Continuar').click();
  await expect(page.getByText('Todavía no hay productos')).toBeVisible();
  await foto('03-vender-vacio');

  await page.getByRole('link', { name: 'Cargar productos' }).click();
  await boton(page, 'Agregar producto').click();
  await page.getByLabel('Nombre').fill('Arroz extra 1 kg');
  await page.getByLabel('Precio (S/)').fill('cuatro');
  await boton(page, 'Guardar producto').click();
  await expect(page.getByText('“cuatro” no es un número')).toBeVisible();
  await foto('04-producto-error');
  await page.getByLabel('Precio (S/)').fill('4,50');
  await page.getByLabel('Costo (S/)').fill('3.80');
  await page.getByLabel('Stock (opcional)').fill('10');
  await page.getByLabel('Categoría').fill('Abarrotes');
  await boton(page, 'Guardar producto').dblclick();
  await expect(page.getByText('Producto agregado.')).toBeVisible();
  await expect(boton(page, /Arroz extra/)).toHaveCount(1);
  await foto('05-inventario');

  await page.getByRole('link', { name: 'Vender' }).click();
  await boton(page, /Arroz extra/).click();
  await boton(page, 'Por monto').click();
  await page.getByLabel('Monto (S/)').fill('1.20');
  await boton(page, 'Agregar a la venta').click();
  await page.getByLabel('Cantidad de Arroz extra 1 kg').fill('3');
  await expect(page.getByRole('dialog').getByText('S/ 14.70')).toBeVisible();
  await page.getByLabel(/Con cuánto paga/).fill('10');
  await boton(page, 'Confirmar venta').click();
  await expect(page.getByText('Faltan S/ 4.70')).toBeVisible();
  await page.getByLabel(/Con cuánto paga/).fill('20');
  await expect(page.getByText('Vuelto: S/ 5.30')).toBeVisible();
  await expect(page.getByText('Faltan S/')).toHaveCount(0);
  await foto('06-cobrar');
  await boton(page, 'Confirmar venta').dblclick();
  await expect(page.getByText('Venta guardada. S/ 14.70 en efectivo. Vuelto: S/ 5.30.')).toBeVisible();
  await expect(page.getByText('Quedan 7')).toBeVisible();
  await expect(boton(page, /Ver venta/)).toHaveCount(0);
  await foto('07-vendido');

  await page.getByRole('link', { name: 'Ventas', exact: true }).click();
  const lista = page.getByRole('list', { name: 'Ventas guardadas' });
  await expect(lista.locator('details')).toHaveCount(1);
  await lista.locator('summary').click();
  await foto('08-ventas');
  await boton(page, 'Anular venta').click();
  await page.getByLabel('Motivo').fill('Se equivocó de producto');
  await foto('09-anular');
  await boton(page, 'Anular').last().click();
  await expect(page.getByText('Anulada', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Inventario' }).click();
  await boton(page, /Arroz extra/).click();
  await boton(page, 'Stock: 10').click();
  await expect(page.getByText('Venta anulada')).toBeVisible();
  await page.getByLabel('Cuánto hay en realidad').fill('2,5');
  await page.getByLabel('Motivo').fill('Conteo');
  await foto('10-stock');
  await boton(page, 'Ajustar stock').click();
  await expect(page.getByText('Stock ajustado.')).toBeVisible();

  await boton(page, 'Salir').click();
  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
  await page.goto('/inventario');
  await expect(page).toHaveURL(/entrar/);
  expect(errores).toEqual([]);
});

test('una venta en efectivo de 3 productos toma 8 toques o menos', async ({ page }) => {
  const { negocio } = await bodega(page, ['Arroz', 'Leche', 'Pan'].map((nombre) => ({ nombre, precioC: 350 })));
  let toques = 0;
  const tocar = async (nombre: RegExp | string) => { toques++; await boton(page, nombre).click(); };
  for (const p of [/Arroz/, /Leche/, /Pan/, /Ver venta/, 'Confirmar venta']) await tocar(p);
  await expect(page.getByText('Venta guardada. S/ 10.50 en efectivo.')).toBeVisible();
  expect(toques).toBeLessThanOrEqual(8);
  expect((await ventasDe(page, negocio)).totalC).toBe(1050);
});

test('10 ventas sin señal, cerrando y abriendo la app, llegan una sola vez', async ({ page, context }, info) => {
  test.slow();
  const { negocio } = await bodega(page, [{ nombre: 'Arroz', precioC: 450 }]);
  await expect(boton(page, /Arroz/)).toBeVisible();
  await sinSenal(page, context);
  let app = page;
  for (let i = 1; i <= 10; i++) {
    await boton(app, /Arroz/).click();
    if (i === 5) {
      // Cerrar con la venta a medio armar: el carrito también se conserva.
      await expect(boton(app, /Ver venta/)).toBeVisible();
      await app.close();
      app = await context.newPage();
      await app.goto('/vender');
    }
    await boton(app, /Ver venta/).click();
    await boton(app, 'Confirmar venta').click();
    await expect(app.getByText('Venta guardada en este celular.')).toBeVisible();
    await expect(app.getByRole('link', { name: i === 1 ? '1 venta por enviar' : `${i} ventas por enviar` })).toBeVisible();
  }
  await expect(app.getByText('Quedan 40')).toBeVisible();
  await app.close();
  app = await context.newPage();
  await app.goto('/ventas');
  await expect(app.getByText('Pendiente', { exact: true })).toHaveCount(10);
  await app.screenshot({ path: `capturas/${info.project.name}-11-pendientes.png` });
  expect((await ventasDe(app, negocio)).ventas).toHaveLength(0);

  await context.setOffline(false);
  await expect(app.getByText('Hecha sin señal')).toHaveCount(10, { timeout: 30_000 });
  await expect(app.getByText('por enviar')).toHaveCount(0);
  const dia = await ventasDe(app, negocio);
  expect(dia.ventas).toHaveLength(10);
  expect(dia.totalC).toBe(4500);
  await app.goto('/vender');
  await expect(app.getByText('Quedan 40')).toBeVisible();
});

test('si el precio cambió, con señal avisa antes de cobrar y sin señal queda lo cobrado', async ({ page, context }, info) => {
  const { negocio, filas } = await bodega(page, [{ nombre: 'Arroz', precioC: 450 }]);
  const precio = async (precioC: number) => {
    const r = await page.request.put(`/api${negocio}/productos/${filas[0]!.id}`, {
      data: { nombre: 'Arroz', codigoBarras: null, categoria: null, precioC, costoC: null, stockMinMil: 0, activo: true },
    });
    expect(r.ok(), await r.text()).toBe(true);
  };
  await boton(page, /Arroz/).click();
  await boton(page, /Ver venta/).click();
  await precio(500);
  await boton(page, 'Confirmar venta').click();
  await expect(page.getByRole('dialog').getByText('S/ 5.00').first()).toBeVisible();
  await page.screenshot({ path: `capturas/${info.project.name}-12-cambio-precio.png` });
  expect((await ventasDe(page, negocio)).ventas).toHaveLength(0);
  await boton(page, 'Confirmar venta').click();
  await expect(page.getByText('Venta guardada. S/ 5.00')).toBeVisible();

  await sinSenal(page, context);
  await boton(page, /Arroz/).click();
  await boton(page, /Ver venta/).click();
  await boton(page, 'Confirmar venta').click();
  await expect(page.getByText('Venta guardada en este celular.')).toBeVisible();
  await precio(600);
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Ventas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Por revisar (1)' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Se vendió con otro precio')).toBeVisible();
  await page.screenshot({ path: `capturas/${info.project.name}-13-por-revisar.png` });
  expect((await ventasDe(page, negocio)).totalC).toBe(1000);
  await boton(page, 'Ya lo revisé').click();
  await expect(page.getByText('Por revisar')).toHaveCount(0);
});

test('subir un Excel de 200 productos y venderlos todos juntos', async ({ page }, info) => {
  test.slow();
  const { negocio } = await bodega(page, []);
  await page.getByRole('link', { name: 'Inventario' }).click();
  await boton(page, 'Subir Excel').click();
  await page.locator('input[type=file]').setInputFiles('pruebas/productos.xlsx');
  await expect(page.getByText('3 filas no se subirán')).toBeVisible();
  await page.getByText('3 filas no se subirán').click();
  await expect(page.getByText(/Fila 202 .*repetido/)).toBeVisible();
  await page.screenshot({ path: `capturas/${info.project.name}-14-excel.png` });
  await boton(page, 'Importar 200 productos').click();
  await expect(page.getByText('200 productos agregados.')).toBeVisible();
  await page.screenshot({ path: `capturas/${info.project.name}-15-inventario.png` });

  await page.getByRole('link', { name: 'Vender' }).click();
  await expect(page.getByRole('heading', { name: 'Vender' })).toBeVisible();
  const busca = page.getByRole('searchbox');
  for (let i = 1; i <= 200; i++) {
    await busca.fill(String(7750000000000 + i)); // lo que hace un lector de códigos
    await busca.press('Enter');
    await expect(busca).toHaveValue('');
  }
  await page.screenshot({ path: `capturas/${info.project.name}-16-vender.png` });
  await boton(page, /Ver venta/).click();
  await boton(page, 'Confirmar venta').click();
  await expect(page.getByText('Venta guardada.')).toBeVisible();
  // 200 productos desde S/ 1.01 hasta S/ 3.00.
  expect((await ventasDe(page, negocio)).totalC).toBe(40_100);
});

test('sin señal, una dirección que no está guardada muestra un aviso propio', async ({ page, context }) => {
  await page.goto('/');
  await sinSenal(page, context);
  await page.goto('/negocio');
  await expect(page.getByRole('heading', { name: 'Sin conexión' })).toBeVisible();
});

test.describe('con fallos simulados', () => {
  // Con el service worker, Playwright no siempre puede interceptar las peticiones.
  test.use({ serviceWorkers: 'block' });

  test('si la respuesta se pierde, la venta no se repite', async ({ page }) => {
    const { negocio } = await bodega(page, [{ nombre: 'Arroz', precioC: 450 }]);
    await page.route('**/ventas', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await r.fetch();
      await r.abort();
    }, { times: 1 });
    await boton(page, /Arroz/).click();
    await boton(page, /Ver venta/).click();
    await boton(page, 'Confirmar venta').click();
    await expect(page.getByText('Venta guardada en este celular.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Vender').first()).toBeVisible();
    await expect(page.getByText('por enviar')).toHaveCount(0, { timeout: 30_000 });
    expect((await ventasDe(page, negocio)).ventas).toHaveLength(1);
    await expect(page.getByText('Quedan 49')).toBeVisible();
  });

  test('una venta rechazada la decide quien la hizo, aunque salga y entre otra persona', async ({ page }, info) => {
    const { negocio } = await bodega(page, [{ nombre: 'Arroz', precioC: 450 }]);
    const correo = ((await (await page.request.get('/api/cuentas/yo')).json()) as { usuario: { correo: string } }).usuario.correo;
    const entrar = async (quien: string) => {
      await page.getByLabel('Correo electrónico').fill(quien);
      await boton(page, 'Entrar').click();
    };
    let hayConexion = false;
    await page.route('**/ventas', (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      return hayConexion ? r.fulfill({ status: 400, json: { mensaje: 'Datos no válidos.' } }) : r.abort();
    });
    await boton(page, /Arroz/).click();
    await boton(page, /Ver venta/).click();
    await boton(page, 'Confirmar venta').click();
    await expect(page.getByText('Venta guardada en este celular.')).toBeVisible();
    hayConexion = true;
    await page.reload();
    await page.getByRole('link', { name: '1 venta por enviar' }).click();
    await expect(page.getByText('No se pudo enviar')).toBeVisible({ timeout: 30_000 });

    await boton(page, 'Salir').click();
    await expect(page.getByText('Todavía hay ventas sin enviar (1).')).toBeVisible();
    await boton(page, 'Salir').last().click();
    await entrar(`${nuevoId()}@prueba.pe`);
    await expect(page.getByRole('heading', { name: 'Configura tu negocio' })).toBeVisible();
    await page.request.post('/api/cuentas/salir', { data: {} });
    await page.goto('/entrar');
    await entrar(correo);
    await page.getByRole('link', { name: '1 venta por enviar' }).click();
    await page.screenshot({ path: `capturas/${info.project.name}-17-rechazada.png` });
    await boton(page, 'Descartar').click();
    await page.getByLabel('Motivo').fill('La anoté dos veces');
    await boton(page, 'Descartar').last().click();
    await expect(page.getByText('Venta descartada')).toBeVisible();
    await expect(page.getByText('por enviar')).toHaveCount(0);
    expect((await ventasDe(page, negocio)).ventas).toHaveLength(0);
  });
});
