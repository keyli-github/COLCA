import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { type Negocio, nuevoNegocio } from '@colca/contratos';
import type { z } from 'zod';
import { LaPersona, type Persona } from '../../comun/acceso.js';
import { Validar } from '../../comun/validar.js';
import { Negocios } from './negocios.js';

@Controller('negocios')
export class NegociosControlador {
  constructor(private readonly negocios: Negocios) {}

  @Post()
  @HttpCode(200)
  crear(@LaPersona() persona: Persona, @Body(new Validar(nuevoNegocio)) datos: z.output<typeof nuevoNegocio>): Promise<Negocio> {
    return this.negocios.crear(persona.id, datos);
  }
}
