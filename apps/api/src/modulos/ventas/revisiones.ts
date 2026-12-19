import { Injectable } from '@nestjs/common';
import type { Revision } from '@colca/contratos';
import type { Acceso } from '../../comun/acceso.js';
import { Base } from '../../comun/base.js';

@Injectable()
export class Revisiones {
  constructor(private readonly base: Base) {}

  pendientes(a: Acceso): Promise<Revision[]> {
    return this.base.enNegocio(a.usuarioId, a.negocioId, async (t) =>
      (await t.revision.findMany({
        where: { negocioId: a.negocioId, resuelta: null }, include: { usuario: true }, orderBy: { creada: 'asc' }, take: 100,
      })).map((r) => ({
        id: r.id, ventaId: r.ventaId, motivo: r.motivo as Revision['motivo'], detalle: r.detalle as string[],
        persona: r.usuario.correo, creada: r.creada.toISOString(),
      })));
  }

  async resolver(a: Acceso, id: string): Promise<void> {
    await this.base.enNegocio(a.usuarioId, a.negocioId, (t) =>
      t.revision.updateMany({ where: { id, negocioId: a.negocioId, resuelta: null }, data: { resuelta: new Date(), resueltaPor: a.usuarioId } }));
  }
}
