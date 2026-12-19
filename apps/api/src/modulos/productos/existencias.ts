import { Prisma } from '../../generado/prisma/client.js';
import type { Acceso } from '../../comun/acceso.js';
import type { Transaccion } from '../../comun/base.js';

export interface Cambio { productoId: string; cantidadMil: number; id?: string }
interface Origen { tipo: 'inicial' | 'importacion' | 'ajuste' | 'venta' | 'anulacion'; ventaId?: string; motivo?: string | null }

/** El primer local del negocio. Con sucursales (5.0), vendrá de la sesión. */
export const localDe = (t: Transaccion, negocioId: string) =>
  t.local.findFirstOrThrow({ where: { negocioId }, orderBy: { creado: 'asc' } });

/** Única forma de cambiar el stock: anota el kardex y actualiza el total en la misma transacción. */
export async function moverStock(t: Transaccion, a: Acceso, localId: string, cambios: Cambio[], origen: Origen): Promise<void> {
  if (!cambios.length) return;
  await t.movimientoStock.createMany({
    data: cambios.map((c) => ({ ...c, ...origen, negocioId: a.negocioId, localId, usuarioId: a.usuarioId })),
  });
  const porProducto = new Map<string, number>();
  for (const c of cambios) porProducto.set(c.productoId, (porProducto.get(c.productoId) ?? 0) + c.cantidadMil);
  // Siempre en el mismo orden: dos ventas a la vez con los mismos productos no se bloquean entre sí.
  const filas = [...porProducto].sort(([x], [y]) => (x < y ? -1 : 1));
  await t.$executeRaw`
    INSERT INTO existencias (negocio_id, local_id, producto_id, stock_mil)
    VALUES ${Prisma.join(filas.map(([id, n]) => Prisma.sql`(${a.negocioId}::uuid, ${localId}::uuid, ${id}::uuid, ${n}::int)`))}
    ON CONFLICT (local_id, producto_id) DO UPDATE SET stock_mil = existencias.stock_mil + excluded.stock_mil`;
}
