/**
 * Dinero en céntimos enteros y cantidades en milésimas enteras.
 * Acepta lo que escribe la gente: 13.50 · 13,50 · S/ 13.50 · 1,234.50 · 1.234,50 · 2
 */
import { ErrorDeDato } from './errores.js';

/** Tope de las columnas integer de PostgreSQL: S/ 21 474 836.47. */
export const MAXIMO_ENTERO = 2_147_483_647;

function aEntero(valor: string | number | null | undefined, decimales: number, que: string): number | null {
  if (valor === null || valor === undefined) return null;
  let t = String(valor).replace(/s\/\.?|soles?|kg|lt?s?|und?|unidades?/gi, '').replace(/\s/g, '');
  if (!t) return null;
  const negativo = t.startsWith('-');
  if (negativo) t = t.slice(1);

  const punto = t.lastIndexOf('.');
  const coma = t.lastIndexOf(',');
  if (punto >= 0 && coma >= 0) {
    // El último separador es el decimal; el otro es de miles.
    const decimal = punto > coma ? '.' : ',';
    t = t.split(decimal === '.' ? ',' : '.').join('').replace(decimal, '.');
  } else if (coma >= 0) {
    const partes = t.split(',');
    // En dinero, «1,234» es mil doscientos treinta y cuatro; en kilos es 1.234.
    const esMiles = partes.length > 2 || (decimales === 2 && partes[1]?.length === 3);
    t = partes.join(esMiles ? '' : '.');
  } else if (t.split('.').length > 2) {
    t = t.split('.').join('');
  }
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) throw new ErrorDeDato(`${que}: “${String(valor)}” no es un número.`);

  // Se redondea sobre los dígitos escritos, sin pasar por decimales flotantes.
  const [entera = '', fraccion = ''] = t.split('.');
  const digitos = fraccion.padEnd(decimales + 1, '0');
  const n = Number((entera || '0') + digitos.slice(0, decimales)) + (Number(digitos[decimales]) >= 5 ? 1 : 0);
  if (n > MAXIMO_ENTERO) throw new ErrorDeDato(`${que} es demasiado grande.`);
  return negativo && n !== 0 ? -n : n;
}

export const aCentimos = (v: string | number | null | undefined, que = 'El monto') => aEntero(v, 2, que);
export const aMilesimas = (v: string | number | null | undefined, que = 'La cantidad') => aEntero(v, 3, que);

/** 1350 → S/ 13.50 */
export function soles(centimos: number): string {
  const s = Math.abs(centimos);
  const entera = String(Math.floor(s / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${centimos < 0 ? '-' : ''}S/ ${entera}.${String(s % 100).padStart(2, '0')}`;
}

const UNIDAD = { u: 'und', kg: 'kg', l: 'L' } as const;

/** 1500, kg → 1.5 kg */
export const cantidad = (milesimas: number, unidad: keyof typeof UNIDAD): string => `${milesimas / 1000} ${UNIDAD[unidad]}`;
