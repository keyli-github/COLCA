import { expect, test } from '@playwright/test';

test('entrar, crear un negocio, crear un producto y verlo', async ({ page }, info) => {
  const foto = (nombre: string) => page.screenshot({ path: `capturas/${info.project.name}-${nombre}.png`, fullPage: true });
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));

  await page.goto('/');
  await foto('0-portada');
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.getByLabel('Correo electrónico').fill(`${crypto.randomUUID()}@prueba.pe`);
  await foto('1-entrar');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByRole('heading', { name: 'Configura tu negocio' })).toBeVisible();
  await page.getByLabel('Nombre del negocio').fill('Bodega San José');
  await foto('2-negocio');
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByText('Todavía no hay productos')).toBeVisible();
  await foto('3-vacio');
  await page.getByRole('button', { name: 'Agregar producto' }).click();
  await page.getByLabel('Nombre').fill('Arroz extra 1 kg');
  await page.getByLabel('Precio de venta (S/)').fill('cuatro');
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await expect(page.getByText('“cuatro” no es un número')).toBeVisible();
  await foto('4-error');

  await page.getByLabel('Precio de venta (S/)').fill('4,50');
  await page.getByLabel('Costo (S/)').fill('3.80');
  await page.getByRole('button', { name: 'Guardar producto' }).dblclick();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('listitem')).toContainText('S/ 4.50');
  await foto('5-lista');

  await page.reload();
  await expect(page.getByRole('listitem')).toContainText('Arroz extra 1 kg');
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(ancho, 'la pantalla no se desborda a los lados').toBe(0);

  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
  await page.goto('/inventario');
  await expect(page).toHaveURL(/entrar/);
  expect(errores).toEqual([]);
});

test('sin señal la app abre su propia página', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto('/inventario');
  await expect(page.getByRole('heading', { name: 'Sin conexión' })).toBeVisible();
});
