import { expect, it } from 'vitest';
import { cantidad, diaLima, subtotal, total } from './index.js';

it('calcula subtotales sin decimales flotantes', () => {
  expect(subtotal(1500, 450)).toBe(675);
  expect(subtotal(333, 100)).toBe(33);
  expect(subtotal(5, 100)).toBe(1); // 0.5 céntimos sube
  expect(subtotal(10_000_000, 100_000_000)).toBe(1_000_000_000_000);
  expect(total([{ cantidadMil: 2000, precioC: 450 }, { cantidadMil: 1000, precioC: 400 }])).toBe(1300);
});

it('el día es el de Lima, no el del servidor', () => {
  expect(diaLima(new Date('2026-12-20T04:59:59Z'))).toBe('2026-12-19');
  expect(diaLima(new Date('2026-12-20T05:00:00Z'))).toBe('2026-12-20');
});

it('muestra cantidades', () => {
  expect(cantidad(1500, 'kg')).toBe('1.5 kg');
  expect(cantidad(-2000, 'u')).toBe('-2 und');
});
