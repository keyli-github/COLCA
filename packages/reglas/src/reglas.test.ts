import { describe, expect, it } from 'vitest';
import { aCentimos, aMilesimas, exigeMotivo, normalizar, puede, soles } from './index.js';

describe('dinero en céntimos', () => {
  it.each([
    ['13.50', 1350], ['13,50', 1350], ['S/ 13.50', 1350], ['S/.2', 200], ['1,234.50', 123450], ['1.234,50', 123450],
    ['1,234', 123400], ['0.1', 10], ['.5', 50], ['2', 200], [2.5, 250], [0.1 + 0.2, 30], ['', null], [null, null],
    ['3.999', 400], ['1.005', 101], ['-2.50', -250],
  ])('%s → %s', (entrada, esperado) => expect(aCentimos(entrada)).toBe(esperado));
  it.each(['doce', '1.2,3,4', '--2', '99999999999'])('rechaza %s', (t) => expect(() => aCentimos(t)).toThrow());
  it('se muestra con miles y dos decimales', () => {
    expect(soles(1350)).toBe('S/ 13.50');
    expect(soles(5)).toBe('S/ 0.05');
    expect(soles(-123456789)).toBe('-S/ 1,234,567.89');
  });
});

describe('cantidades en milésimas', () => {
  it.each([['1,5', 1500], ['0.5 kg', 500], ['1,234', 1234], ['2', 2000], ['0.125', 125], ['10 und', 10000]])(
    '%s → %s', (e, v) => expect(aMilesimas(e)).toBe(v));
});

it('normalizar ignora tildes, mayúsculas y espacios', () =>
  expect(normalizar('  Café   ALTOMAYO ')).toBe('cafe altomayo'));

describe('permisos', () => {
  it('el cajero vende y fía, pero no ve costos, ni edita, ni anula', () => {
    expect(puede('cajero', 'vender')).toBe(true);
    expect(puede('cajero', 'fiar')).toBe(true);
    for (const a of ['ver.costos', 'productos.editar', 'anular'] as const) expect(puede('cajero', a)).toBe(false);
  });
  it('“solo ver” no escribe nada, pero ve ganancias', () => {
    for (const a of ['vender', 'productos.editar', 'caja'] as const) expect(puede('lector', a)).toBe(false);
    expect(puede('lector', 'ver.ganancias')).toBe(true);
  });
  it('el encargado no maneja el equipo ni ve ganancias', () => {
    expect(puede('encargado', 'equipo')).toBe(false);
    expect(puede('encargado', 'ver.ganancias')).toBe(false);
    expect(puede('encargado', 'ver.costos')).toBe(true);
  });
  it('solo el dueño maneja equipo, plan y auditoría', () => {
    for (const a of ['equipo', 'plan', 'auditoria'] as const) {
      expect(puede('dueno', a)).toBe(true);
      expect(puede('encargado', a)).toBe(false);
    }
  });
  it('el encargado anula con motivo; el dueño no lo necesita', () => {
    expect(exigeMotivo('encargado', 'anular')).toBe(true);
    expect(exigeMotivo('dueno', 'anular')).toBe(false);
  });
});
