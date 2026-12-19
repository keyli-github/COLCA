import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '../generado/prisma/client.js';
import type { Entorno } from './entorno.js';

export const ENTORNO = Symbol('ENTORNO');
export type Transaccion = Prisma.TransactionClient;

@Injectable()
export class Base implements OnModuleDestroy {
  /**
   * Sin negocio: solo sirve para usuarios y sesiones.
   * En las demás tablas, la seguridad por fila hace que no devuelva nada.
   */
  readonly global: PrismaClient;

  constructor(@Inject(ENTORNO) entorno: Entorno) {
    this.global = new PrismaClient({ adapter: new PrismaPg({ connectionString: entorno.DATABASE_URL }) });
  }

  /** Transacción que solo ve los negocios donde trabaja la persona. */
  comoUsuario<T>(usuarioId: string, hacer: (t: Transaccion) => Promise<T>): Promise<T> {
    return this.con(usuarioId, '', hacer);
  }

  /** Transacción que solo ve y escribe datos de ese negocio. */
  enNegocio<T>(usuarioId: string, negocioId: string, hacer: (t: Transaccion) => Promise<T>): Promise<T> {
    return this.con(usuarioId, negocioId, hacer);
  }

  private con<T>(usuarioId: string, negocioId: string, hacer: (t: Transaccion) => Promise<T>): Promise<T> {
    return this.global.$transaction(async (t) => {
      // «true» limita los valores a esta transacción: la conexión vuelve limpia al grupo.
      await t.$queryRaw`SELECT set_config('app.usuario_id', ${usuarioId}, true), set_config('app.negocio_id', ${negocioId}, true)`;
      return hacer(t);
    }, { maxWait: 10_000, timeout: 15_000 });
  }

  async onModuleDestroy() {
    await this.global.$disconnect();
  }
}
