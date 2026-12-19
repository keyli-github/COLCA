import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ajusteStock, edicionProducto, Movimiento, nuevoProducto, Producto, ResultadoImportacion } from '@colca/contratos';
import { exigeMotivo, normalizar, puede } from '@colca/reglas';
import type { z } from 'zod';
import type { Acceso } from '../../comun/acceso.js';
import { Base, type Transaccion } from '../../comun/base.js';
import type { Existencia, Producto as Fila } from '../../generado/prisma/client.js';
import { localDe, moverStock } from './existencias.js';

type Nuevo = z.output<typeof nuevoProducto>;

const aProducto = (p: Fila & { existencias: Existencia[] }, a: Acceso): Producto => ({
  id: p.id, nombre: p.nombre, codigoBarras: p.codigoBarras, unidad: p.unidad as Producto['unidad'], categoria: p.categoria,
  precioC: p.precioC, stockMil: p.existencias.reduce((s, e) => s + e.stockMil, 0), stockMinMil: p.stockMinMil, activo: p.activo,
  ...(puede(a.rol, 'ver.costos') && { costoC: p.costoC }),
});

@Injectable()
export class Productos {
  constructor(private readonly base: Base) {}

  /** Incluye los quitados, con activo = false. */
  lista(a: Acceso): Promise<Producto[]> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) =>
      (await t.producto.findMany({ where: { negocioId: a.negocioId }, include: { existencias: true }, orderBy: { nombreNorm: 'asc' } }))
        .map((p) => aProducto(p, a)));
  }

  /** Repetir el mismo envío devuelve el producto ya guardado, sin sumar stock otra vez. */
  crear(a: Acceso, datos: Nuevo): Promise<Producto> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      await this.alta(t, a, [datos], 'inicial');
      const guardado = await this.uno(t, a, datos.id);
      if (guardado) return guardado;
      throw await this.choque(t, a, datos.id, datos.nombre, datos.codigoBarras);
    });
  }

  importar(a: Acceso, filas: Nuevo[]): Promise<ResultadoImportacion> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      await this.alta(t, a, filas, 'importacion');
      const guardados = await t.producto.findMany({ where: { negocioId: a.negocioId, id: { in: filas.map((f) => f.id) } }, select: { id: true } });
      const ids = new Set(guardados.map((p) => p.id));
      return { creados: ids.size, yaEstaban: filas.filter((f) => !ids.has(f.id)).map((f) => f.nombre) };
    });
  }

  editar(a: Acceso, id: string, datos: z.output<typeof edicionProducto>): Promise<Producto> {
    const nombreNorm = normalizar(datos.nombre);
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      const choque = await t.producto.findFirst({ where: { ...this.mismo(a, nombreNorm, datos.codigoBarras), id: { not: id } } });
      if (choque) throw await this.choque(t, a, id, datos.nombre, datos.codigoBarras);
      const { count } = await t.producto.updateMany({ where: { id, negocioId: a.negocioId }, data: { ...datos, nombreNorm } });
      if (!count) throw new NotFoundException('No encontramos ese producto.');
      return (await this.uno(t, a, id))!;
    });
  }

  /** La persona escribe cuánto contó; el sistema anota la diferencia. */
  ajustar(a: Acceso, id: string, datos: z.output<typeof ajusteStock>): Promise<Producto> {
    if (exigeMotivo(a.rol, 'stock.ajustar') && !datos.motivo) throw new BadRequestException('Escribe el motivo del ajuste.');
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      if (!(await this.uno(t, a, id))) throw new NotFoundException('No encontramos ese producto.');
      const local = await localDe(t, a.negocioId);
      // Bloquea la fila: una venta simultánea espera y no se pierde.
      const [fila] = await t.$queryRaw<{ stock_mil: number }[]>`
        SELECT stock_mil FROM existencias WHERE local_id = ${local.id}::uuid AND producto_id = ${id}::uuid FOR UPDATE`;
      if (!(await t.movimientoStock.findUnique({ where: { id: datos.id } }))) {
        const cambio = { id: datos.id, productoId: id, cantidadMil: datos.contadoMil - (fila?.stock_mil ?? 0) };
        await moverStock(t, a, local.id, [cambio], { tipo: 'ajuste', motivo: datos.motivo || null });
      }
      return (await this.uno(t, a, id))!;
    });
  }

  kardex(a: Acceso, productoId: string): Promise<Movimiento[]> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) =>
      (await t.movimientoStock.findMany({
        where: { negocioId: a.negocioId, productoId }, include: { usuario: true }, orderBy: { creado: 'desc' }, take: 100,
      })).map((m) => ({
        id: m.id, tipo: m.tipo as Movimiento['tipo'], cantidadMil: m.cantidadMil, motivo: m.motivo,
        persona: m.usuario.correo, creado: m.creado.toISOString(),
      })));
  }

  /** Crea los que no existen. El stock inicial se anota solo para los recién creados. */
  private async alta(t: Transaccion, a: Acceso, filas: Nuevo[], tipo: 'inicial' | 'importacion') {
    const creados = await t.producto.createManyAndReturn({
      data: filas.map((f) => ({ ...f, stockMil: undefined, nombreNorm: normalizar(f.nombre), negocioId: a.negocioId })),
      skipDuplicates: true, select: { id: true },
    });
    const stock = new Map(filas.map((f) => [f.id, f.stockMil]));
    const local = await localDe(t, a.negocioId);
    await moverStock(t, a, local.id, creados.map((p) => ({ productoId: p.id, cantidadMil: stock.get(p.id)! })), { tipo });
  }

  private async uno(t: Transaccion, a: Acceso, id: string): Promise<Producto | null> {
    const p = await t.producto.findFirst({ where: { id, negocioId: a.negocioId }, include: { existencias: true } });
    return p && aProducto(p, a);
  }

  private mismo(a: Acceso, nombreNorm: string, codigoBarras: string | null) {
    return { negocioId: a.negocioId, OR: [{ nombreNorm }, ...(codigoBarras ? [{ codigoBarras }] : [])] };
  }

  private async choque(t: Transaccion, a: Acceso, id: string, nombre: string, codigo: string | null) {
    const otro = await t.producto.findFirst({ where: { ...this.mismo(a, normalizar(nombre), codigo), id: { not: id } } });
    if (!otro) return new ConflictException('Ese código de operación ya se usó. Vuelve a intentarlo.');
    const que = otro.nombreNorm === normalizar(nombre) ? `Ya tienes un producto llamado “${otro.nombre}”.` : `Ese código de barras ya es de “${otro.nombre}”.`;
    return new ConflictException(otro.activo ? que : `${que} Está entre los quitados: puedes volver a activarlo.`);
  }
}
