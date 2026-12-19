/** Reconoce las columnas de un Excel de productos, tal como lo tenga la bodega. */
import { normalizar } from './textos.js';

export type Celda = string | number | boolean | Date | null | undefined;

export const CAMPOS = [
  { clave: 'nombre', nombre: 'Nombre', obligatorio: true, palabras: ['producto', 'nombre', 'descripcion', 'articulo', 'item'] },
  { clave: 'precio', nombre: 'Precio de venta', obligatorio: true, palabras: ['precio', 'precio venta', 'precio de venta', 'pv', 'p venta', 'precio s', 'venta'] },
  { clave: 'costo', nombre: 'Costo', obligatorio: false, palabras: ['costo', 'costo s', 'precio compra', 'precio de compra', 'p compra', 'compra'] },
  { clave: 'stock', nombre: 'Stock', obligatorio: false, palabras: ['stock', 'cantidad', 'existencia', 'existencias', 'inventario', 'cant'] },
  { clave: 'stockMin', nombre: 'Stock mínimo', obligatorio: false, palabras: ['stock minimo', 'minimo', 'stock min', 'min'] },
  { clave: 'categoria', nombre: 'Categoría', obligatorio: false, palabras: ['categoria', 'tipo', 'familia', 'linea'] },
  { clave: 'codigo', nombre: 'Código de barras', obligatorio: false, palabras: ['codigo de barras', 'codigo barras', 'codigo', 'cod', 'ean', 'barcode', 'sku'] },
  { clave: 'unidad', nombre: 'Unidad', obligatorio: false, palabras: ['unidad', 'unidad medida', 'unidad de medida', 'um', 'u m', 'medida'] },
] as const;
export type Campo = (typeof CAMPOS)[number]['clave'];
/** Para cada campo, el número de su columna, o -1 si el archivo no la trae. */
export type Mapa = Record<Campo, number>;

const limpia = (c: Celda) => normalizar(String(c ?? '').replace(/[^\p{L}\p{N}]+/gu, ' '));

/** Primero busca el nombre exacto; después, el que empieza o termina igual. */
export function adivinarColumnas(cabecera: readonly Celda[]): Mapa {
  const columnas = cabecera.map(limpia);
  const mapa = Object.fromEntries(CAMPOS.map((c) => [c.clave, -1])) as Mapa;
  const usadas = new Set<number>();
  for (const exacta of [true, false]) {
    for (const c of CAMPOS) {
      if (mapa[c.clave] >= 0) continue;
      const i = columnas.findIndex((col, k) => !usadas.has(k)
        && c.palabras.some((p) => (exacta ? col === p : col.startsWith(`${p} `) || col.endsWith(` ${p}`))));
      if (i >= 0) {
        mapa[c.clave] = i;
        usadas.add(i);
      }
    }
  }
  return mapa;
}

/** Entre las hojas del archivo, la que más columnas de producto tiene. */
export function mejorHoja<T extends { nombre: string; filas: Celda[][] }>(hojas: readonly T[]): T | null {
  let mejor: T | null = null;
  let puntos = -1;
  for (const h of hojas) {
    if (!h.filas[0]) continue;
    const m = adivinarColumnas(h.filas[0]);
    const n = Object.values(m).filter((i) => i >= 0).length + (m.nombre >= 0 && m.precio >= 0 ? 10 : 0) + (/producto/i.test(h.nombre) ? 3 : 0);
    if (n > puntos) {
      mejor = h;
      puntos = n;
    }
  }
  return mejor;
}

export function leerUnidad(c: Celda): 'u' | 'kg' | 'l' {
  const t = limpia(c);
  if (/^(kg|kgs|kilo|kilos|kilogramos?)$/.test(t)) return 'kg';
  return /^(l|lt|lts|litro|litros)$/.test(t) ? 'l' : 'u';
}
