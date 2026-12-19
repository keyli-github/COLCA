/**
 * Quién entra. Toda ruta pide sesión salvo las marcadas con @Publica.
 * Una ruta con :negocioId pide además ser miembro y declarar su permiso con @Permiso.
 */
import {
  type CanActivate, createParamDecorator, type ExecutionContext, ForbiddenException, Injectable,
  InternalServerErrorException, NotFoundException, SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Accion, puede, type Rol } from '@colca/reglas';
import type { Request } from 'express';
import { z } from 'zod';
import { Sesiones } from '../modulos/cuentas/sesiones.js';
import { Base } from './base.js';

export interface Persona { id: string; correo: string }
export interface Acceso { usuarioId: string; negocioId: string; rol: Rol }
type Peticion = Request & { persona?: Persona; acceso?: Acceso };

const PUBLICA = 'colca:publica';
const PERMISO = 'colca:permiso';
export const Publica = () => SetMetadata(PUBLICA, true);
/** Basta con tener uno de los permisos. */
export const Permiso = (...acciones: [Accion, ...Accion[]]) => SetMetadata(PERMISO, acciones);

export const LaPersona = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Peticion>().persona!);
export const ElAcceso = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Peticion>().acceso!);

@Injectable()
export class Portero implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sesiones: Sesiones,
    private readonly base: Base,
  ) {}

  async canActivate(c: ExecutionContext): Promise<boolean> {
    const donde = [c.getHandler(), c.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLICA, donde)) return true;

    const peticion = c.switchToHttp().getRequest<Peticion>();
    const persona = await this.sesiones.persona(peticion.headers.cookie);
    if (!persona) throw new UnauthorizedException('Entra para continuar.');
    peticion.persona = persona;

    const negocioId = peticion.params.negocioId;
    if (negocioId === undefined) return true;

    // Quien no es miembro recibe lo mismo que si el negocio no existiera.
    const noExiste = () => new NotFoundException('No encontramos ese negocio.');
    const id = z.uuid().safeParse(negocioId);
    if (!id.success) throw noExiste();
    const miembro = await this.base.comoUsuario(persona.id, (t) =>
      t.miembro.findUnique({ where: { negocioId_usuarioId: { negocioId: id.data, usuarioId: persona.id } } }));
    if (!miembro) throw noExiste();

    const acciones = this.reflector.getAllAndOverride<Accion[] | undefined>(PERMISO, donde);
    if (!acciones) throw new InternalServerErrorException('Falta declarar el permiso de esta ruta.');
    const rol = miembro.rol as Rol;
    if (!acciones.some((accion) => puede(rol, accion))) throw new ForbiddenException('Tu rol no permite hacer esto.');
    peticion.acceso = { usuarioId: persona.id, negocioId: id.data, rol };
    return true;
  }
}
