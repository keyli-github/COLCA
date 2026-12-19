import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { descarte, nuevaVenta, Venta, VentasDelDia } from '@colca/contratos';
import { diaLima, exigeMotivo, puede, soles, subtotal, total } from '@colca/reglas';
import type { z } from 'zod';
import type { Acceso } from '../../comun/acceso.js';
import { Base, type Transaccion } from '../../comun/base.js';
import { CatalogoCambio } from '../../comun/errores.js';
import type { Prisma } from '../../generado/prisma/client.js';
import { localDe, moverStock } from '../productos/existencias.js';

type Nueva = z.output<typeof nuevaVenta>;
type Aviso = { motivo: 'precio' | 'producto' | 'hora' | 'descartada'; detalle: string[] };

const CON_TODO = { items: { orderBy: { n: 'asc' } }, cobros: true, usuario: true } satisfies Prisma.VentaInclude;
type Fila = Prisma.VentaGetPayload<{ include: typeof CON_TODO }>;

const aVenta = (v: Fila): Venta => ({
  id: v.id, hecha: v.hecha.toISOString(), vendedor: v.usuario.correo, totalC: v.totalC, metodo: v.cobros[0]!.metodo as Venta['metodo'],
  sinSenal: v.sinSenal, anulada: v.anulada !== null, motivoAnulacion: v.motivoAnulacion,
  items: v.items.map((i) => ({
    productoId: i.productoId, nombre: i.nombre, unidad: i.unidad as Venta['items'][number]['unidad'], cantidadMil: i.cantidadMil, precioC: i.precioC,
  })),
});

const MINUTO = 60_000;
const DIA = 86_400_000;

/** Un reloj adelantado pondría la venta en un día que no existe: se usa la hora de llegada. */
function horaDe(hecha: Date, ahora: Date): { hecha: Date; aviso: Aviso | null } {
  const diferencia = hecha.getTime() - ahora.getTime();
  if (diferencia <= 5 * MINUTO && diferencia >= -30 * DIA) return { hecha: diferencia > 0 ? ahora : hecha, aviso: null };
  const aviso: Aviso = { motivo: 'hora', detalle: [`El celular marcaba ${diaLima(hecha)} y la venta llegó el ${diaLima(ahora)}. Revisa la fecha del celular.`] };
  return { hecha: diferencia > 0 ? ahora : hecha, aviso };
}

@Injectable()
export class Ventas {
  constructor(private readonly base: Base) {}

  /**
   * Una venta ya cobrada (sinSenal) se guarda siempre, con el precio que se cobró.
   * Con señal, si el catálogo cambió, se pide confirmar antes de guardar.
   */
  registrar(a: Acceso, v: Nueva): Promise<Venta> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      const repetida = await this.una(t, a, v.id);
      if (repetida) return repetida;

      const ids = v.items.flatMap((i) => i.productoId ?? []);
      const catalogo = new Map((await t.producto.findMany({ where: { negocioId: a.negocioId, id: { in: ids } } })).map((p) => [p.id, p]));
      const avisos = this.comparar(v, catalogo);
      if (avisos.length && !v.sinSenal) throw new CatalogoCambio(avisos.flatMap((x) => x.detalle).join(' '));

      const hora = horaDe(new Date(v.hecha), new Date());
      if (hora.aviso) avisos.push(hora.aviso);
      const totalC = total(v.items);
      const local = await localDe(t, a.negocioId);
      const { count } = await t.venta.createMany({
        data: {
          id: v.id, negocioId: a.negocioId, localId: local.id, usuarioId: a.usuarioId, dia: new Date(diaLima(hora.hecha)), hecha: hora.hecha,
          sinSenal: v.sinSenal, totalC, recibidoC: v.recibidoC !== null && v.recibidoC >= totalC ? v.recibidoC : null,
        },
        skipDuplicates: true,
      });
      // El mismo envío llegó dos veces a la vez: el otro ya la guardó completa.
      if (!count) {
        const guardada = await this.una(t, a, v.id);
        if (guardada) return guardada;
        throw new ConflictException('Ese código de venta ya se usó.');
      }

      const de = { negocioId: a.negocioId, ventaId: v.id };
      await t.ventaItem.createMany({
        data: v.items.map((i, n) => {
          const p = i.productoId ? catalogo.get(i.productoId) : undefined;
          return {
            ...de, n, productoId: p?.id ?? null, nombre: p?.nombre ?? i.nombre, unidad: p?.unidad ?? i.unidad, cantidadMil: i.cantidadMil,
            precioC: i.precioC, costoC: p?.costoC ?? null, subtotalC: subtotal(i.cantidadMil, i.precioC),
          };
        }),
      });
      await t.cobro.create({ data: { ...de, metodo: v.metodo, montoC: totalC } });
      const salidas = v.items.flatMap((i) => (i.productoId && catalogo.has(i.productoId) ? [{ productoId: i.productoId, cantidadMil: -i.cantidadMil }] : []));
      await moverStock(t, a, local.id, salidas, { tipo: 'venta', ventaId: v.id });
      await this.avisar(t, a, v.id, avisos);
      return (await this.una(t, a, v.id))!;
    });
  }

  delDia(a: Acceso, dia: string): Promise<VentasDelDia> {
    const todas = puede(a.rol, 'ver.reportes');
    const where = { negocioId: a.negocioId, dia: new Date(dia), ...(!todas && { usuarioId: a.usuarioId }) };
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      const ventas = await t.venta.findMany({ where, include: CON_TODO, orderBy: { hecha: 'desc' }, take: 300 });
      const suma = todas ? await t.venta.aggregate({ where: { ...where, anulada: null }, _sum: { totalC: true } }) : null;
      return { dia, ventas: ventas.map(aVenta), ...(suma && { totalC: suma._sum.totalC ?? 0 }) };
    });
  }

  anular(a: Acceso, id: string, motivo: string): Promise<Venta> {
    if (exigeMotivo(a.rol, 'anular') && !motivo) throw new BadRequestException('Escribe por qué anulas la venta.');
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      // Solo el primero que la anula devuelve el stock.
      const { count } = await t.venta.updateMany({
        where: { id, negocioId: a.negocioId, anulada: null }, data: { anulada: new Date(), anuladaPor: a.usuarioId, motivoAnulacion: motivo || null },
      });
      if (count) {
        const salidas = await t.movimientoStock.findMany({ where: { negocioId: a.negocioId, ventaId: id, tipo: 'venta' } });
        const vuelta = salidas.map((m) => ({ productoId: m.productoId, cantidadMil: -m.cantidadMil }));
        if (salidas[0]) await moverStock(t, a, salidas[0].localId, vuelta, { tipo: 'anulacion', ventaId: id, motivo: motivo || null });
      }
      const venta = await this.una(t, a, id);
      if (!venta) throw new NotFoundException('No encontramos esa venta.');
      return venta;
    });
  }

  /** Una venta que el celular no logró enviar y la persona quita de su lista. Queda constancia. */
  async descartar(a: Acceso, { venta, motivo }: z.output<typeof descarte>): Promise<void> {
    await this.base.enNegocio(a.usuarioId, a.negocioId, async (t) => {
      if (await this.una(t, a, venta.id)) return;
      const items = venta.items.map((i) => i.nombre).join(', ');
      await this.avisar(t, a, venta.id, [{ motivo: 'descartada', detalle: [`Venta de ${soles(total(venta.items))} (${items}). Motivo: ${motivo}`] }]);
    });
  }

  private comparar(v: Nueva, catalogo: Map<string, { nombre: string; precioC: number; activo: boolean }>): Aviso[] {
    const precio = new Set<string>();
    const producto = new Set<string>();
    for (const i of v.items) {
      if (!i.productoId) continue;
      const p = catalogo.get(i.productoId);
      if (!p?.activo) producto.add(`“${p?.nombre ?? i.nombre}” ya no está en el inventario.`);
      else if (p.precioC !== i.precioC) precio.add(`“${p.nombre}”: en la venta, ${soles(i.precioC)}; precio actual, ${soles(p.precioC)}.`);
    }
    return [
      ...(precio.size ? [{ motivo: 'precio' as const, detalle: [...precio] }] : []),
      ...(producto.size ? [{ motivo: 'producto' as const, detalle: [...producto] }] : []),
    ];
  }

  private async avisar(t: Transaccion, a: Acceso, ventaId: string, avisos: Aviso[]) {
    if (avisos.length) {
      await t.revision.createMany({ data: avisos.map((x) => ({ ...x, ventaId, negocioId: a.negocioId, usuarioId: a.usuarioId })), skipDuplicates: true });
    }
  }

  private async una(t: Transaccion, a: Acceso, id: string): Promise<Venta | null> {
    const v = await t.venta.findFirst({ where: { id, negocioId: a.negocioId }, include: CON_TODO });
    return v && aVenta(v);
  }
}
