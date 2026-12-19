import { expect, it } from 'vitest';
import { adivinarColumnas, leerUnidad, mejorHoja } from './index.js';

it('reconoce el Excel que se baja de Negocio en IA', () => {
  const m = adivinarColumnas(['Producto', 'Precio S/', 'Costo S/', 'Stock', 'Stock mínimo', 'Categoría', 'Proveedor']);
  expect(m).toEqual({ nombre: 0, precio: 1, costo: 2, stock: 3, stockMin: 4, categoria: 5, codigo: -1, unidad: -1 });
});
it('reconoce cabeceras típicas de bodega', () => {
  expect(adivinarColumnas(['Cód.', 'Descripción', 'P. Venta', 'P. Compra', 'Cantidad', 'U.M.']))
    .toMatchObject({ codigo: 0, nombre: 1, precio: 2, costo: 3, stock: 4, unidad: 5 });
});
it('elige la hoja de productos entre otras', () => {
  const hojas = [
    { nombre: 'Ventas', filas: [['Fecha', 'Producto', 'Cantidad', 'Total S/']] },
    { nombre: 'Productos', filas: [['Producto', 'Precio S/', 'Costo S/', 'Stock']] },
    { nombre: 'Vacía', filas: [] },
  ];
  expect(mejorHoja(hojas)?.nombre).toBe('Productos');
});
it.each([['KG', 'kg'], ['Kilos', 'kg'], ['Lt.', 'l'], ['UND', 'u'], [null, 'u']] as const)('unidad %s → %s', (t, u) => expect(leerUnidad(t)).toBe(u));
