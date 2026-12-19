import { ConflictException, Injectable } from '@nestjs/common';
import type { nuevoProducto, Producto } from '@colca/contratos';
import { normalizar, puede } from '@colca/reglas';
import type { z } from 'zod';
import type { Acceso } from '../../comun/acceso.js';
import { Base } from '../../comun/base.js';
import type { Producto as Fila } from '../../generado/prisma/client.js';

const aProducto = (p: Fila, verCosto: boolean): Producto => ({
  id: p.id, nombre: p.nombre, codigoBarras: p.codigoBarras, unidad: p.unidad as Producto['unidad'], precioC: p.precioC,
  ...(verCosto && { costoC: p.costoC }),
});

@Injectable()
export class Productos {
  constructor(private readonly base: Base) {}

  lista(a: Acceso): Promise<Producto[]> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      const filas = await t.producto.findMany({ where: { negocioId: a.negocioId }, orderBy: { nombreNorm: 'asc' } });
      return filas.map((p) => aProducto(p, puede(a.rol, 'ver.costos')));
    });
  }

  /** Repetir el mismo envío devuelve el producto ya guardado. */
  crear(a: Acceso, datos: z.output<typeof nuevoProducto>): Promise<Producto> {
    const nombreNorm = normalizar(datos.nombre);
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      await t.producto.createMany({ data: { ...datos, nombreNorm, negocioId: a.negocioId }, skipDuplicates: true });
      const guardado = await t.producto.findFirst({ where: { id: datos.id, negocioId: a.negocioId } });
      if (guardado) return aProducto(guardado, puede(a.rol, 'ver.costos'));

      const choque = await t.producto.findFirst({
        where: { negocioId: a.negocioId, OR: [{ nombreNorm }, ...(datos.codigoBarras ? [{ codigoBarras: datos.codigoBarras }] : [])] },
      });
      if (!choque) throw new ConflictException('Ese código de operación ya se usó. Vuelve a intentarlo.');
      throw new ConflictException(choque.nombreNorm === nombreNorm
        ? `Ya tienes un producto llamado “${choque.nombre}”.`
        : `Ese código de barras ya es de “${choque.nombre}”.`);
    });
  }
}
