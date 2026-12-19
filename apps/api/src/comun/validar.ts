import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** @Body(new Validar(forma)): rechaza lo que no cumple con la forma compartida. */
export class Validar<T> implements PipeTransform<unknown, T> {
  constructor(private readonly forma: ZodType<T>) {}

  transform(valor: unknown): T {
    const r = this.forma.safeParse(valor);
    if (!r.success) throw new BadRequestException(r.error.issues[0]?.message ?? 'Revisa los datos.');
    return r.data;
  }
}
