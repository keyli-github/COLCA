import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Base } from '../../comun/base.js';

export const COOKIE = 'colca_sesion';
export const DURACION_MS = 30 * 86_400_000;
const huella = (token: string) => createHash('sha256').update(token).digest('hex');

function tokenDe(cookies: string | undefined): string | null {
  for (const parte of (cookies ?? '').split(';')) {
    const [clave, valor] = parte.trim().split('=');
    if (clave === COOKIE && valor) return valor;
  }
  return null;
}

@Injectable()
export class Sesiones {
  constructor(private readonly base: Base) {}

  /** Crea la cuenta si el correo es nuevo. Devuelve el token de la cookie. */
  async abrir(correo: string): Promise<string> {
    const usuario = await this.base.global.usuario.upsert({
      where: { correo }, update: {}, create: { id: randomUUID(), correo },
    });
    const token = randomBytes(32).toString('base64url');
    await this.base.global.sesion.create({
      data: { huella: huella(token), usuarioId: usuario.id, vence: new Date(Date.now() + DURACION_MS) },
    });
    return token;
  }

  async persona(cookies: string | undefined) {
    const token = tokenDe(cookies);
    if (!token) return null;
    const sesion = await this.base.global.sesion.findUnique({
      where: { huella: huella(token), vence: { gt: new Date() } }, include: { usuario: true },
    });
    return sesion && { id: sesion.usuario.id, correo: sesion.usuario.correo };
  }

  async cerrar(cookies: string | undefined): Promise<void> {
    const token = tokenDe(cookies);
    if (token) await this.base.global.sesion.deleteMany({ where: { huella: huella(token) } });
  }
}
