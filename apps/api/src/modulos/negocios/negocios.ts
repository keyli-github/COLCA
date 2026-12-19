import { ConflictException, Injectable } from '@nestjs/common';
import type { Negocio, nuevoNegocio } from '@colca/contratos';
import type { z } from 'zod';
import { Base } from '../../comun/base.js';
import type { Miembro, Negocio as Fila } from '../../generado/prisma/client.js';

const aNegocio = ({ negocio: n, rol }: Miembro & { negocio: Fila }): Negocio => ({
  id: n.id, nombre: n.nombre, ciudad: n.ciudad, rubro: n.rubro as Negocio['rubro'], modo: n.modo as Negocio['modo'],
  metodos: n.metodos as Negocio['metodos'], rol: rol as Negocio['rol'],
});

@Injectable()
export class Negocios {
  constructor(private readonly base: Base) {}

  deLaPersona(usuarioId: string): Promise<Negocio[]> {
    return this.base.comoUsuario(usuarioId, async (t) =>
      (await t.miembro.findMany({ where: { usuarioId }, include: { negocio: true }, orderBy: { creado: 'asc' } })).map(aNegocio));
  }

  /** Quien lo crea queda como dueño. Repetir el mismo envío devuelve el negocio ya creado. */
  async crear(usuarioId: string, datos: z.output<typeof nuevoNegocio>): Promise<Negocio> {
    await this.base.enNegocio(usuarioId, datos.id, async (t) => {
      const { count } = await t.negocio.createMany({ data: datos, skipDuplicates: true });
      // Si el id ya existía no se escribe nada más: podría ser el negocio de otra persona.
      if (!count) return;
      await t.miembro.create({ data: { negocioId: datos.id, usuarioId, rol: 'dueno' } });
      await t.local.create({ data: { negocioId: datos.id, nombre: 'Principal' } });
    });
    const negocio = (await this.deLaPersona(usuarioId)).find((n) => n.id === datos.id);
    if (!negocio) throw new ConflictException('Ese código ya se usó. Vuelve a intentarlo.');
    return negocio;
  }
}
