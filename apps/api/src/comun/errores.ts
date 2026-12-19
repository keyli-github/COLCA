import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { RespuestaError } from '@colca/contratos';
import { ErrorDeDato } from '@colca/reglas';
import type { Response } from 'express';

/** Todo error sale como { mensaje }. Los inesperados se registran y no muestran detalles internos. */
@Catch()
export class FiltroDeErrores implements ExceptionFilter {
  private readonly registro = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost) {
    let estado = 500;
    let mensaje = 'Algo falló de nuestro lado. Intenta otra vez.';
    if (error instanceof HttpException) {
      estado = error.getStatus();
      mensaje = error.message;
    } else if (error instanceof ErrorDeDato) {
      estado = 400;
      mensaje = error.message;
    } else {
      this.registro.error(error instanceof Error ? error.stack : String(error));
    }
    host.switchToHttp().getResponse<Response>().status(estado).json({ mensaje } satisfies RespuestaError);
  }
}
