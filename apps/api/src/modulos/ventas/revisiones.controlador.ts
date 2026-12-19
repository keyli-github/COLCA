import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { idDelCelular, type Revision } from '@colca/contratos';
import { type Acceso, ElAcceso, Permiso } from '../../comun/acceso.js';
import { Validar } from '../../comun/validar.js';
import { Revisiones } from './revisiones.js';

/** Para quien puede anular: dueño y encargado. */
@Controller('negocios/:negocioId/revisiones')
@Permiso('anular')
export class RevisionesControlador {
  constructor(private readonly revisiones: Revisiones) {}

  @Get()
  pendientes(@ElAcceso() a: Acceso): Promise<Revision[]> {
    return this.revisiones.pendientes(a);
  }

  @Post(':id/resolver')
  @HttpCode(204)
  resolver(@ElAcceso() a: Acceso, @Param('id', new Validar(idDelCelular)) id: string): Promise<void> {
    return this.revisiones.resolver(a, id);
  }
}
