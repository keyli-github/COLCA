import { Body, Controller, Get, HttpCode, Inject, NotFoundException, Post, Req, Res } from '@nestjs/common';
import { type EntrarConCorreo, entrarConCorreo, type Sesion } from '@colca/contratos';
import type { CookieOptions, Request, Response } from 'express';
import { LaPersona, type Persona, Publica } from '../../comun/acceso.js';
import { ENTORNO } from '../../comun/base.js';
import type { Entorno } from '../../comun/entorno.js';
import { Validar } from '../../comun/validar.js';
import { Negocios } from '../negocios/negocios.js';
import { COOKIE, DURACION_MS, Sesiones } from './sesiones.js';

@Controller('cuentas')
export class CuentasControlador {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly sesiones: Sesiones,
    private readonly negocios: Negocios,
    @Inject(ENTORNO) private readonly entorno: Entorno,
  ) {
    this.cookie = { httpOnly: true, sameSite: 'lax', path: '/', secure: entorno.NODE_ENV === 'production' };
  }

  /** Entrada de prueba, sin clave. Google y clave llegan en la Fase 3. */
  @Publica()
  @Post('entrar-prueba')
  @HttpCode(204)
  async entrar(@Body(new Validar(entrarConCorreo)) datos: EntrarConCorreo, @Res({ passthrough: true }) res: Response) {
    if (!this.entorno.DEV_LOGIN) throw new NotFoundException('No encontramos esa dirección.');
    res.cookie(COOKIE, await this.sesiones.abrir(datos.correo), { ...this.cookie, maxAge: DURACION_MS });
  }

  @Publica()
  @Post('salir')
  @HttpCode(204)
  async salir(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sesiones.cerrar(req.headers.cookie);
    res.clearCookie(COOKIE, this.cookie);
  }

  @Get('yo')
  async yo(@LaPersona() persona: Persona): Promise<Sesion> {
    return { usuario: persona, negocios: await this.negocios.deLaPersona(persona.id) };
  }
}
