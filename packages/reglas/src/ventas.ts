/** Cuentas de una venta. El celular y el servidor usan estas mismas. */

/** 1.5 kg (1500 milésimas) a S/ 4.50 (450) → 675 céntimos. Medio céntimo sube. */
export const subtotal = (cantidadMil: number, precioC: number): number => Math.floor((cantidadMil * precioC + 500) / 1000);

export const total = (items: readonly { cantidadMil: number; precioC: number }[]): number =>
  items.reduce((suma, i) => suma + subtotal(i.cantidadMil, i.precioC), 0);

/** Fecha de Lima (UTC-5 todo el año) en AAAA-MM-DD. */
export const diaLima = (momento: Date): string => new Date(momento.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
