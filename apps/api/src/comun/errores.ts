import { type ArgumentsHost, Catch, ConflictException, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { RespuestaError } from '@colca/contratos';
import { ErrorDeDato } from '@colca/reglas';
import type { Response } from 'express';

/** Con señal, la persona debe ver el precio nuevo antes de cobrar. */
export class CatalogoCambio extends ConflictException {}

/** Todo error sale como { mensaje }. Los inesperados se registran y no muestran detalles internos. */
@Catch()
export class FiltroDeErrores implements ExceptionFilter {
  private readonly registro = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost) {
    let estado = 500;
    let codigo: RespuestaError['codigo'];
    let mensaje = 'Algo falló de nuestro lado. Intenta otra vez.';
    if (error instanceof HttpException) {
      estado = error.getStatus();
      mensaje = error.message;
      if (error instanceof CatalogoCambio) codigo = 'catalogo_cambio';
    } else if (error instanceof ErrorDeDato) {
      estado = 400;
      mensaje = error.message;
    } else {
      this.registro.error(error instanceof Error ? error.stack : String(error));
    }
    host.switchToHttp().getResponse<Response>().status(estado).json({ mensaje, codigo } satisfies RespuestaError);
  }
}
